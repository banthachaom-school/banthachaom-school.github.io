// =====================================================================
// portal-smoke.mjs — สคริปต์ตรวจสุขภาพเว็บโรงเรียนบ้านท่าชะอม (ครบ 9 หน้า)
// วิธีรัน: node tests/portal-smoke.mjs
// ตรวจสอบ: 1) Inline JS syntax  2) sw.js PRE_CACHE files exist
//          3) Playwright iPhone (390×844) overflow, Quick Switcher,
//             Dialog, UX Guard, และ pageerror
// =====================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/lib/node_modules/playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const PAGES = [
  { name: 'portal',     file: 'index.html',                            urlPath: '/' },
  { name: 'academic',   file: 'ระบบวิชาการ/index.html',               urlPath: '/ระบบวิชาการ/' },
  { name: 'savings',    file: 'ระบบออมทรัพย์/index.html',             urlPath: '/ระบบออมทรัพย์/' },
  { name: 'attendance', file: 'ระบบลงเวลา/index.html',                urlPath: '/ระบบลงเวลา/' },
  { name: 'sarabun',    file: 'ระบบสารบัญ/index.html',                urlPath: '/ระบบสารบัญ/' },
  { name: 'budget',     file: 'ระบบบริหารงาน/index.html',             urlPath: '/ระบบบริหารงาน/' },
  { name: 'bus',        file: 'ระบบค่ารถ/index.html',                 urlPath: '/ระบบค่ารถ/' },
  { name: 'care',       file: 'ระบบดูแลช่วยเหลือนักเรียน/index.html', urlPath: '/ระบบดูแลช่วยเหลือนักเรียน/' },
  { name: 'staff',      file: 'ทำเนียบบุคลากร/index.html',            urlPath: '/ทำเนียบบุคลากร/' },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
};

let failed = false;
function fail(msg) {
  console.error('❌', msg);
  failed = true;
}

// ---------- 1) Check inline <script> syntax across all 9 pages ----------
console.log('=== [1/3] Inline JS syntax check ===');
for (const p of PAGES) {
  const html = fs.readFileSync(path.join(root, p.file), 'utf8');
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  for (let i = 0; i < scripts.length; i++) {
    const code = scripts[i][1];
    if (!code.trim()) continue;
    try {
      new Function(code);
    } catch (err) {
      fail(`${p.name} (${p.file}) script#${i}: ${err.message}`);
    }
  }
  console.log(`  OK ${p.name} (${scripts.length} scripts)`);
}

// ---------- 2) Check sw.js PRE_CACHE entries exist on disk ----------
console.log('\n=== [2/3] sw.js PRE_CACHE integrity ===');
const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const cacheNameMatch = swSrc.match(/const CACHE_NAME = '([^']+)'/);
const preCacheMatch = swSrc.match(/const PRE_CACHE = \[([\s\S]*?)\];/);
console.log('  CACHE_NAME:', cacheNameMatch ? cacheNameMatch[1] : '(missing)');
if (!preCacheMatch) {
  fail('sw.js PRE_CACHE array not found');
} else {
  const entries = [...preCacheMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  let missing = 0;
  for (const raw of entries) {
    const clean = raw.split('?')[0].replace(/^\.\//, '');
    const fp = path.join(root, clean);
    if (!fs.existsSync(fp)) {
      fail(`PRE_CACHE missing file: ${raw}`);
      missing++;
    }
  }
  console.log(`  OK ${entries.length - missing}/${entries.length} files exist`);
}

// ---------- 3) Playwright iPhone (390×844) smoke test ----------
console.log('\n=== [3/3] Playwright iPhone (390×844) smoke test ===');
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let fp = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
  if (!fs.existsSync(fp)) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ args: ['--no-sandbox'] });

try {
  for (const p of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => {
      // Allow expected missing CDN global when offline smoke test aborts external hosts
      if (/^(supabase) is not defined$/i.test(e.message)) return;
      errs.push(e.message);
    });
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base + p.urlPath, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(300);

    const check = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      hasFab: !!document.querySelector('.qs-fab'),
      hasQSLoaded: !!window.__btcQuickSwitcherLoaded,
      hasDlg: typeof window.schoolConfirm === 'function',
      hasUX: !!window.__btcUxGuardLoaded,
    }));

    // หน้าแรก (portal) ซ่อนปุ่มลอย .qs-fab เพื่อไม่ให้ซ้ำซ้อนกับเมนูหลัก แต่ยังโหลด Ctrl+K ไว้; หน้าย่อยทั้ง 8 ต้องมี .qs-fab
    const qsOk = p.name === 'portal' ? (check.hasQSLoaded && !check.hasFab) : (check.hasQSLoaded && check.hasFab);
    const ok = errs.length === 0 && check.overflowX <= 2 && qsOk && check.hasDlg && check.hasUX;
    if (!ok) fail(`${p.name}: ${JSON.stringify({ errs, ...check })}`);
    else console.log(`  OK ${p.name} (overflowX=${check.overflowX}, QS=${p.name === 'portal' ? 'Ctrl+K-only' : 'FAB+Ctrl+K'}, Dlg+UX)`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failed) {
  console.error('\nSMOKE SUITE FAILED');
  process.exit(1);
}
console.log('\n✅ ALL 9 PAGES PASSED SMOKE SUITE');
