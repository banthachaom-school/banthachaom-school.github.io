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
})();
