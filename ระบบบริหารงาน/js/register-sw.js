// PWA Service Worker — แยกจาก index.html เพื่อให้กำหนด CSP ที่ไม่อนุญาต inline script ได้ในขั้นถัดไป
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('../sw.js', { scope: '../' })
      .catch(function (error) {
        // อย่ากลืนข้อผิดพลาดเงียบ: CSP/path ผิดต้องเห็นใน console ระหว่าง smoke test
        console.warn('ลงทะเบียน Service Worker ไม่สำเร็จ:', error);
      });
  });
}
