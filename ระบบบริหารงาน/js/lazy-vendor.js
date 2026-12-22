// =====================================================================
// LazyVendor — โหลดไลบรารีหนักเฉพาะตอนกดใช้งานจริง (ลดโหลดหน้าแรก ~2.44 MB)
// รองรับ CSP script-src 'self' และคงค่า SRI integrity ของ vendor ทุกตัว
// =====================================================================
(function () {
  'use strict';

  var _inflight = {};
  var _toastEl = null;
  var _toastTimer = null;

  function showStatus(msg) {
    if (!_toastEl) {
      _toastEl = document.createElement('div');
      _toastEl.id = 'lazy-vendor-status';
      _toastEl.setAttribute('role', 'status');
      _toastEl.setAttribute('aria-live', 'polite');
      _toastEl.style.cssText =
        'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);z-index:9999;' +
        'background:var(--ink,#1e293b);color:var(--white,#fff);padding:8px 16px;' +
        'border-radius:999px;font-size:13px;font-weight:500;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.22);pointer-events:none;' +
        'opacity:0;transition:opacity .18s ease;max-width:90vw;text-align:center;';
      document.body.appendChild(_toastEl);
    }
    clearTimeout(_toastTimer);
    _toastEl.textContent = msg;
    _toastEl.style.opacity = '1';
  }

  function hideStatus() {
    if (!_toastEl) return;
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(function () {
      if (_toastEl) _toastEl.style.opacity = '0';
    }, 180);
  }

  function loadScriptOnce(src, integrity) {
    if (_inflight[src]) return _inflight[src];
    var p = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      if (integrity) s.integrity = integrity;
      s.onload = function () { resolve(); };
      s.onerror = function () {
        delete _inflight[src];
        s.remove();
        reject(new Error('ไม่สามารถโหลด ' + src));
      };
      document.head.appendChild(s);
    });
    _inflight[src] = p;
    return p;
  }

  function ensureXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    showStatus('กำลังเตรียมตัวอ่านไฟล์ Excel…');
    return loadScriptOnce(
      './vendor/xlsx-0.18.5.min.js',
      'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw'
    ).then(function () {
      hideStatus();
      return window.XLSX;
    }, function (err) {
      hideStatus();
      throw err;
    });
  }

  function ensureChart() {
    if (typeof window.Chart !== 'undefined') return Promise.resolve(window.Chart);
    return loadScriptOnce(
      './vendor/chart-4.4.0.min.js',
      'sha384-DhxhYObIMeMNGyAG7iK11OHzBIKyEIeRL0ad1iFPAOwZB8iirUlTT0O/WJJUk8+o'
    ).then(function () {
      if (typeof window.applyChartThemeDefaults === 'function') {
        window.applyChartThemeDefaults();
      }
      return window.Chart;
    });
  }

  function ensureDocx() {
    if (typeof window.downloadDoc === 'function' && typeof window.downloadAllDocs === 'function' && window.docx) {
      return Promise.resolve();
    }
    showStatus('กำลังเตรียมตัวสร้างเอกสาร Word…');
    return loadScriptOnce(
      './vendor/docx-9.7.1.min.js',
      'sha384-9OH56uLhIvkZkwF0jWNlfpcK3gPuSy5DfEMNqKe156wCpkND+MDdtaRyd05kwpG0'
    )
      .then(function () {
        if (typeof GARUDA_B64 !== 'undefined') return;
        return loadScriptOnce('./js/pdf-engine.js');
      })
      .then(function () {
        if (typeof window.downloadDoc === 'function' && typeof window.downloadAllDocs === 'function') return;
        return loadScriptOnce('./js/docx-templates.js?v=20261217-smart-proc');
      })
      .then(function () {
        hideStatus();
      }, function (err) {
        hideStatus();
        throw err;
      });
  }

  window.LazyVendor = {
    ensureXlsx: ensureXlsx,
    ensureChart: ensureChart,
    ensureDocx: ensureDocx
  };
})();
