// Chart.js วาดลง <canvas> ไม่รับสีจาก CSS variable อัตโนมัติ — ต้องตั้งสีข้อความ/เส้นกริดเอง
// ตาม dark mode ตอนนี้ก่อนสร้างกราฟจริง (theme-sync.js ใส่ class dark-mode ให้ <html> ไปแล้วตั้งแต่ <head>)
window.applyChartThemeDefaults = function () {
  if (!window.Chart) return;
  var _isDark = document.documentElement.classList.contains('dark-mode');
  Chart.defaults.color = _isDark ? '#A9A39C' : '#696969';
  Chart.defaults.borderColor = _isDark ? 'rgba(240,238,236,.12)' : 'rgba(20,20,19,.08)';
};
window.applyChartThemeDefaults();

// สีข้างบนตั้งครั้งเดียวตอนโหลดหน้า — ถ้าเปิด Portal อีกแท็บ/หน้าต่างแล้วสลับ dark mode ขณะ
// ค้างอยู่แท็บ "กราฟ" เงินนอกพอดี canvas ที่วาดไปแล้วจะไม่รีเฟรชสีเอง (Chart.js ไม่ reactive ต่อ CSS var)
// ฟังอีเวนต์ storage ซ้ำ (เหมือน theme-sync.js) แล้วสั่งวาดกราฟใหม่เฉพาะตอนอยู่แท็บกราฟจริง
window.addEventListener('storage', function (event) {
  if (event.key === 'schoolPortalTheme' && typeof EXT_LOADED !== 'undefined' && EXT_LOADED
      && typeof EXT_TAB !== 'undefined' && EXT_TAB === 'charts') {
    renderExtCharts(getExtFiltered());
  }
});
