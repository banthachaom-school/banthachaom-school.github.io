// PWA Service Worker — ใช้ร่วมกันทุกหน้า (รองรับ CSP script-src 'self' โดยไม่ใช้ inline script)
(function () {
  if (!('serviceWorker' in navigator)) return;

  var script = document.currentScript;
  var swUrl = (script && script.getAttribute('data-sw')) || '';
  var scope = (script && script.getAttribute('data-scope')) || '';

  if (!swUrl && script && script.src) {
    // shared/register-sw.js อยู่ลึกกว่า sw.js ที่ root 1 ชั้น
    swUrl = new URL('../sw.js', script.src).href;
    scope = new URL('../', script.src).href;
  }
  if (!swUrl) return;

  function register() {
    navigator.serviceWorker.register(swUrl, scope ? { scope: scope } : undefined)
      .catch(function (error) {
        // อย่ากลืนข้อผิดพลาดเงียบ: CSP หรือ path ผิดต้องเห็นใน console ระหว่าง smoke test
        console.warn('ลงทะเบียน Service Worker ไม่สำเร็จ:', error);
      });
  }

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }

  // Smart hover/touch prefetch สำหรับลิงก์ภายในเว็บ (เคารพ Data Saver และไม่ prefetch หน้า auth)
  var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) return;
  var prefetched = Object.create(null);

  function shouldPrefetch(a) {
    if (!a || !a.getAttribute) return null;
    var raw = a.getAttribute('href') || '';
    if (!raw || raw[0] === '#' || /^(javascript|mailto|tel):/i.test(raw)) return null;
    if (a.target && a.target !== '_self') return null;
    if (a.hasAttribute('download')) return null;
    var url;
    try { url = new URL(raw, location.href); } catch (e) { return null; }
    if (url.origin !== location.origin) return null;
    if (url.pathname === location.pathname && url.search === location.search) return null;
    if (/auth-callback\.html$/i.test(url.pathname)) return null;
    if (!/\/$|\.html$/i.test(url.pathname)) return null;
    if (prefetched[url.href]) return null;
    return url.href;
  }

  function warmLink(ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    var href = shouldPrefetch(a);
    if (!href) return;
    prefetched[href] = true;
    var link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'document';
    link.href = href;
    document.head.appendChild(link);
  }

  document.addEventListener('pointerenter', warmLink, { capture: true, passive: true });
  document.addEventListener('touchstart', warmLink, { capture: true, passive: true });
})();
