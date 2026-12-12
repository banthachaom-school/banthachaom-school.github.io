// =====================================================================
// Service Worker — โรงเรียนบ้านท่าชะอม
// v1.0 — cache-first static, network-only API
// =====================================================================
const CACHE_NAME = 'banthacha-om-v73-scheduler-pro'; // Timetable scheduler v3: Lower/Upper primary periods + hrs/term, per-teacher allowedRooms & kitchen duty 5x6 blocker, Room/Teacher dual view + high-res PNG export
// ⚠️ พบว่า sw.js ใช้ stale-while-revalidate ทุกไฟล์ same-origin (ยกเว้น NO_CACHE_PATHS/HOSTS) รวมถึง
// js/pdf-templates.js ด้วย — คืน cache เก่าทันทีเสมอ ค่อย update cache ใน background ไว้ใช้รอบถัดไป
// ทำให้ push โค้ดใหม่ขึ้น GitHub Pages ไม่พอ ต้อง hard refresh ก็ยังไม่เห็นของใหม่ในรอบเดียว (Pam เจอจริง
// 2026-07-10 — กด "1. ขอดำเนิน" ยังโหลด jsPDF เก่าอยู่ทั้งที่ push โค้ด HTML+print ไปแล้ว) ต้อง bump
// CACHE_NAME ทุกครั้งที่แก้ไฟล์ static (js/*, index.html ฯลฯ) ที่ต้องการให้ผู้ใช้เห็นทันที ไม่งั้น SW จะ
// เสิร์ฟของเก่าเงียบๆ ต่อไปเรื่อยๆ จนกว่า cache จะถูกล้าง

// ไฟล์ที่ pre-cache ตอน install
const PRE_CACHE = [
  './shared/liquid-glass.css',
  './shared/time-phase.js',
  './shared/chaom-garden.js',
  './assets/school-logo.jpg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './manifest.json',
];

// domain ที่ไม่ cache (API calls)
const NO_CACHE_HOSTS = [
  'script.google.com',
  'supabase.co',
  'fonts.googleapis.com',  // โหลดสดเสมอ
  'fonts.gstatic.com',
  'cdn.jsdelivr.net',
];

// ไฟล์ในโดเมนตัวเองที่ต้องโหลดสดเสมอ ห้าม cache แม้จะ same-origin
// (system-status.js: ต้องเห็นผลทันทีตอน admin เปลี่ยนสถานะเปิด/ปิดระบบ)
const NO_CACHE_PATHS = [
  'system-status.js',
  'auth-callback.html',
  'js/school-auth.js',
  'js/portal-admin-auth.js',
  'js/portal-homepage-features.js',
  'runtime-config.json',
];

// Read the budget bootstrap together with the network-only HTML.
const BUDGET_BOOTSTRAP_PATHS = ['budget-actions.js','config.js','init.js']
  .map(file => encodeURI('/ระบบบริหารงาน/js/' + file));

// Query กลุ่มนี้อาจถือ credential/session ห้ามแตะ Cache Storage แม้เป็น same-origin
const SENSITIVE_QUERY_PARAMS = ['pw', 'code', 'access_token', 'refresh_token'];

function isApiCall(url) {
  if (NO_CACHE_HOSTS.some(h => url.hostname.includes(h))) return true;
  if (NO_CACHE_PATHS.some(p => url.pathname.endsWith(p))) return true;
  return false;
}

// ─── INSTALL ─────────────────────────────────────────────────────────
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // ล้มเหลวแต่ละไฟล์ได้ — ไม่ให้ block install ทั้งหมด
      return Promise.allSettled(PRE_CACHE.map(url => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE ────────────────────────────────────────────────────────
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH ───────────────────────────────────────────────────────────
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Regression tests ต้องอ่านไฟล์ปัจจุบันเสมอ ไม่เช่นนั้น stale-while-revalidate อาจคืน JS เก่าแล้วผ่านลวง
  if (url.searchParams.has('m04-test')) return;

  if (SENSITIVE_QUERY_PARAMS.some(name => url.searchParams.has(name))) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }));
    return;
  }

  if (url.origin === self.location.origin && BUDGET_BOOTSTRAP_PATHS.some(path => url.pathname.endsWith(path))) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }));
    return;
  }

  // API calls → network only (ห้าม cache ข้อมูลสด)
  if (isApiCall(url)) return;

  // GET only
  if (e.request.method !== 'GET') return;

  // HTML shell อาจมี auth/session bootstrap ห้าม stale-while-revalidate เพราะจะรันรุ่นเก่าก่อนหนึ่งรอบ
  if (e.request.mode === 'navigate' || e.request.destination === 'document') {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ออฟไลน์</title><p style="font-family:sans-serif;padding:24px">ขณะนี้ออฟไลน์ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วเปิดใหม่เพื่อเข้าสู่ระบบอย่างปลอดภัย</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    )));
    return;
  }

  e.respondWith(
    caches.match(e.request).then(cached => {
      // Stale-while-revalidate: คืน cache ทันที + update ใน background
      const networkFetch = fetch(e.request).then(response => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return response;
      }).catch(() => null);

      return cached || networkFetch;
    })
  );
});
