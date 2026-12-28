// =====================================================================
// ux-guard.js — แจ้งเตือนเน็ตหลุด/กลับมา + Auto-Draft ร่างฟอร์มสำคัญ
// โรงเรียนบ้านท่าชะอม · CSP-safe (script-src 'self', zero inline handlers)
// =====================================================================
(function () {
  if (window.__btcUxGuardLoaded) return;
  window.__btcUxGuardLoaded = true;

  // ---------- 1) Offline / Online Banner ----------
  var netBanner = null;
  var hideTimer = null;

  function ensureBanner() {
    if (netBanner) return netBanner;
    netBanner = document.createElement('div');
    netBanner.className = 'btc-net-banner';
    netBanner.setAttribute('role', 'status');
    netBanner.setAttribute('aria-live', 'polite');
    document.body.appendChild(netBanner);
    return netBanner;
  }

  function showOffline() {
    clearTimeout(hideTimer);
    var el = ensureBanner();
    el.classList.remove('is-online');
    el.textContent = '📡 ไม่มีสัญญาณอินเทอร์เน็ต — กรุณารอสักครู่ก่อนบันทึก';
    el.classList.add('is-visible');
  }

  function showOnline() {
    clearTimeout(hideTimer);
    var el = ensureBanner();
    el.classList.add('is-online');
    el.textContent = '✅ กลับมาเชื่อมต่ออินเทอร์เน็ตแล้ว';
    el.classList.add('is-visible');
    hideTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2800);
  }

  window.addEventListener('offline', showOffline);
  window.addEventListener('online', showOnline);

  // ---------- 2) Auto-Draft สำหรับฟอร์มงานสารบัญ (เฉพาะฟิลด์ไม่ลับ) ----------
  function setupSarabunDraft() {
    var path = decodeURIComponent(location.pathname || '');
    if (path.indexOf('ระบบสารบัญ') === -1) return;

    var DRAFT_KEY = 'btc_draft_sarabun_v1';
    var fieldIds = ['docTitle', 'docNo', 'fromOrg'];
    var els = fieldIds.map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!els.length) return;

    function readDraft() {
      try {
        var raw = localStorage.getItem(DRAFT_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }
    function saveDraft() {
      var data = {};
      var hasVal = false;
      els.forEach(function (el) {
        var v = (el.value || '').trim();
        if (v) { data[el.id] = v; hasVal = true; }
      });
      try {
        if (hasVal) localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: data, ts: Date.now() }));
        else localStorage.removeItem(DRAFT_KEY);
      } catch (e) {}
    }
    var saveTimer = null;
    function clearDraft() {
      clearTimeout(saveTimer);
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
      var activeBar = document.querySelector('.btc-draft-bar');
      if (activeBar) activeBar.hidden = true;
    }
    // เปิดให้หน้าสารบัญเรียกตรงเมื่ออัปโหลดสำเร็จหรือกดล้างไฟล์ (หน้าสารบัญไม่ได้ใช้ <form>)
    window.btcClearSarabunDraft = clearDraft;

    els.forEach(function (el) {
      el.addEventListener('input', function () {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveDraft, 450);
      });
    });

    document.addEventListener('submit', function () { clearDraft(); }, true);
    document.addEventListener('reset', function () { clearDraft(); }, true);
    var resArea = document.getElementById('resultArea');
    if (resArea && typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () {
        if (resArea.querySelector('.result.success')) clearDraft();
      }).observe(resArea, { childList: true, subtree: true });
    }

    var saved = readDraft();
    var allEmpty = els.every(function (el) { return !(el.value || '').trim(); });
    if (saved && saved.data && allEmpty && (Date.now() - (saved.ts || 0)) < 7 * 24 * 3600 * 1000) {
      var bar = document.createElement('div');
      bar.className = 'btc-draft-bar';
      var lbl = document.createElement('span');
      lbl.textContent = '📝 พบร่างข้อมูลหนังสือที่พิมพ์ค้างไว้';
      var restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'btc-draft-btn is-primary';
      restoreBtn.textContent = 'กู้คืนร่าง';
      var dropBtn = document.createElement('button');
      dropBtn.type = 'button';
      dropBtn.className = 'btc-draft-btn';
      dropBtn.textContent = 'ลบทิ้ง';

      restoreBtn.addEventListener('click', function () {
        els.forEach(function (el) {
          if (saved.data[el.id] != null) {
            el.value = saved.data[el.id];
            el.dispatchEvent(new Event('input', { bubbles: true }));
          }
        });
        bar.hidden = true;
        if (typeof window.schoolToast === 'function') window.schoolToast('กู้คืนร่างเรียบร้อยแล้ว', 'ok');
      });
      dropBtn.addEventListener('click', function () {
        clearDraft();
        bar.hidden = true;
      });

      bar.appendChild(lbl);
      bar.appendChild(restoreBtn);
      bar.appendChild(dropBtn);
      document.body.appendChild(bar);
    }
  }

  function init() {
    if (!navigator.onLine) showOffline();
    setupSarabunDraft();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
