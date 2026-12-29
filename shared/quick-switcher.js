// =====================================================================
// quick-switcher.js — ทางลัดไปด่วนข้ามทุกระบบ (Ctrl+K / ⌘K) + จำบริบทล่าสุด
// โรงเรียนบ้านท่าชะอม · รองรับ strict CSP (script-src 'self', no inline handlers)
// =====================================================================
(function () {
  if (window.__btcQuickSwitcherLoaded) return;
  window.__btcQuickSwitcherLoaded = true;

  var script = document.currentScript;
  var baseUrl = '';
  try {
    baseUrl = script && script.src ? new URL('../', script.src).href : new URL('./', location.href).href;
  } catch (e) {
    baseUrl = '/';
  }

  var RECENT_KEY = 'btc_qs_recent_v1';
  var CLASSROOM_KEY = 'btc_last_classroom_v1';
  var MAX_RECENT = 3;

  var ITEMS = [
    { id: 'home',       icon: '🏠', title: 'หน้าหลักพอร์ทัล',             desc: 'รวมระบบงานและประกาศโรงเรียน',      path: 'index.html',                       kw: 'หน้าแรก พอร์ทัล home portal รวมระบบ' },
    { id: 'randomizer', icon: '🎲', title: 'สุ่มรายชื่อนักเรียน 3D',       desc: 'โหมดสุ่ม 12 แบบ พร้อมคัทซีน',      path: 'ระบบวิชาการ/index.html#randomizer', kw: 'สุ่มชื่อ สุ่มนักเรียน เป็ด ufo เซียมซี กาชา 3d randomizer' },
    { id: 'academic',   icon: '📚', title: 'ระบบวิชาการ & ตารางสอน',       desc: 'ตารางสอน จัดสอนแทน ทะเบียนนักเรียน', path: 'ระบบวิชาการ/index.html',           kw: 'วิชาการ ตารางสอน สอนแทน ทะเบียน รายชื่อ academic' },
    { id: 'savings',    icon: '💰', title: 'ระบบออมทรัพย์นักเรียน',        desc: 'ฝาก-ถอน ยอดสะสม สมุดคู่ฝาก',        path: 'ระบบออมทรัพย์/index.html',         kw: 'ออมทรัพย์ ฝาก ถอน เงินนักเรียน savings' },
    { id: 'attendance', icon: '⏱️', title: 'ระบบลงเวลาปฏิบัติงาน',        desc: 'เช็คชื่อ สแกนหน้า สถิติมาสาย/ลา',   path: 'ระบบลงเวลา/index.html',            kw: 'ลงเวลา เช็คชื่อ สแกนหน้า สาย ลา attendance' },
    { id: 'sarabun',    icon: '📄', title: 'ระบบงานสารบัญ',               desc: 'รับ-ส่งหนังสือ ออกเลขที่หนังสือ',   path: 'ระบบสารบัญ/index.html',            kw: 'สารบัญ สารบรรณ หนังสือรับ หนังสือส่ง ออกเลข sarabun' },
    { id: 'budget',     icon: '🗂️', title: 'ระบบการเงินและพัสดุ',          desc: 'โครงการ จัดซื้อจัดจ้าง สแกนใบเสร็จ', path: 'ระบบบริหารงาน/index.html',         kw: 'การเงิน พัสดุ งบประมาณ จัดซื้อ ใบเสร็จ budget' },
    { id: 'bus',        icon: '🚌', title: 'ระบบค่ารถนักเรียน',            desc: 'บันทึกจ่ายค่ารถรายเดือนและสรุปยอด', path: 'ระบบค่ารถ/index.html',             kw: 'ค่ารถ รถโรงเรียน นักเรียน bus' },
    { id: 'care',       icon: '💗', title: 'ระบบดูแลช่วยเหลือนักเรียน',     desc: 'คัดกรอง เยี่ยมบ้าน บันทึกดูแล',     path: 'ระบบดูแลช่วยเหลือนักเรียน/index.html', kw: 'ดูแลช่วยเหลือ เยี่ยมบ้าน คัดกรอง care' },
    { id: 'staff',      icon: '👥', title: 'ทำเนียบบุคลากร',              desc: 'รายชื่อครู ตำแหน่ง และช่องทางติดต่อ', path: 'ทำเนียบบุคลากร/index.html',       kw: 'บุคลากร ครู ทำเนียบ รายชื่อครู staff' }
  ];

  // ---------- Utility ----------
  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function currentPageId() {
    var p = decodeURIComponent(location.pathname || '');
    if (location.hash === '#randomizer' && p.indexOf('ระบบวิชาการ') !== -1) return 'randomizer';
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      if (it.id === 'home' || it.id === 'randomizer') continue;
      var seg = it.path.split('/')[0];
      if (seg && p.indexOf(seg) !== -1) return it.id;
    }
    return 'home';
  }

  function recordRecent(id) {
    if (!id) return;
    var list = readJson(RECENT_KEY, []);
    if (!Array.isArray(list)) list = [];
    list = [id].concat(list.filter(function (x) { return x !== id; })).slice(0, MAX_RECENT);
    writeJson(RECENT_KEY, list);
  }

  function resolveHref(relPath) {
    try { return new URL(relPath, baseUrl).href; } catch (e) { return relPath; }
  }

  function activateHashTab() {
    var hash = (location.hash || '').replace(/^#/, '');
    if (!hash) return;
    var map = { randomizer: '[data-tab="randomizer"]', timetable: '[data-tab="timetable"]', registry: '[data-tab="registry"]', setup: '[data-tab="setup"]' };
    var sel = map[hash];
    if (!sel) return;
    var tries = 0;
    function tryClick() {
      var btn = document.querySelector(sel);
      if (btn) {
        if (btn.getAttribute('aria-selected') !== 'true') btn.click();
        return;
      }
      if (++tries < 20) setTimeout(tryClick, 120);
    }
    setTimeout(tryClick, 60);
  }

  // ---------- Smart Context Memory: จำชั้นเรียนล่าสุดของครู ----------
  function setupClassroomMemory() {
    var selectors = ['#rnd-room-sel', '#sched-view-room', '#roster-room-sel'];
    function syncSelect(el) {
      if (!el || el.dataset.btcMemBound) return;
      el.dataset.btcMemBound = '1';
      el.addEventListener('change', function () {
        if (el.value) {
          try { localStorage.setItem(CLASSROOM_KEY, el.value); } catch (e) {}
        }
      });
    }
    function applySaved(el) {
      if (!el) return;
      var saved = '';
      try { saved = localStorage.getItem(CLASSROOM_KEY) || ''; } catch (e) {}
      if (!saved || el.value === saved) return;
      var hasOpt = Array.prototype.some.call(el.options || [], function (o) { return o.value === saved; });
      if (hasOpt) {
        el.value = saved;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    selectors.forEach(function (sel) {
      var el = document.querySelector(sel);
      if (!el) return;
      syncSelect(el);
      if (el.options && el.options.length > 1) {
        applySaved(el);
      } else {
        // รอ option ถูกเติมแบบ async แล้วค่อยคืนค่าครั้งเดียว
        var mo = new MutationObserver(function () {
          if (el.options && el.options.length > 1) {
            mo.disconnect();
            applySaved(el);
          }
        });
        mo.observe(el, { childList: true });
        setTimeout(function () { mo.disconnect(); }, 6000);
      }
    });
  }

  // ---------- UI Construction ----------
  var fab, backdrop, dialog, input, listEl;
  var activeIndex = 0;
  var renderedItems = [];
  var lastFocused = null;

  function buildUI() {
    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'qs-fab';
    fab.setAttribute('aria-label', 'เปิดทางลัดไปด่วน (Ctrl+K)');
    fab.setAttribute('aria-haspopup', 'dialog');

    var iconSpan = document.createElement('span');
    iconSpan.setAttribute('aria-hidden', 'true');
    iconSpan.textContent = '⚡';
    var lblSpan = document.createElement('span');
    lblSpan.textContent = 'ไปด่วน';
    var kbdSpan = document.createElement('kbd');
    kbdSpan.className = 'qs-fab-kbd';
    kbdSpan.textContent = /Mac|iPhone|iPad/i.test(navigator.platform || '') ? '⌘K' : 'Ctrl K';
    fab.appendChild(iconSpan);
    fab.appendChild(lblSpan);
    fab.appendChild(kbdSpan);

    backdrop = document.createElement('div');
    backdrop.className = 'qs-backdrop';
    backdrop.hidden = true;

    dialog = document.createElement('div');
    dialog.className = 'qs-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'ทางลัดไปด่วนข้ามระบบ');

    var head = document.createElement('div');
    head.className = 'qs-head';
    var sIcon = document.createElement('span');
    sIcon.className = 'qs-search-icon';
    sIcon.setAttribute('aria-hidden', 'true');
    sIcon.textContent = '🔎';
    input = document.createElement('input');
    input.type = 'search';
    input.className = 'qs-input';
    input.placeholder = 'ค้นหาระบบ เช่น สุ่มชื่อ, ออมทรัพย์...';
    input.autocomplete = 'off';
    input.spellcheck = false;
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'qs-close';
    closeBtn.setAttribute('aria-label', 'ปิดหน้าต่างไปด่วน');
    closeBtn.textContent = 'ปิด';
    head.appendChild(sIcon);
    head.appendChild(input);
    head.appendChild(closeBtn);

    listEl = document.createElement('div');
    listEl.className = 'qs-list';
    listEl.setAttribute('role', 'listbox');

    var foot = document.createElement('div');
    foot.className = 'qs-foot';
    var footHint = document.createElement('span');
    footHint.className = 'qs-foot-keys';
    footHint.textContent = '↑↓ เลือก · Enter เปิด · Esc ปิด';
    var footCount = document.createElement('span');
    footCount.textContent = 'โรงเรียนบ้านท่าชะอม';
    foot.appendChild(footHint);
    foot.appendChild(footCount);

    dialog.appendChild(head);
    dialog.appendChild(listEl);
    dialog.appendChild(foot);
    backdrop.appendChild(dialog);

    var isHome = currentPageId() === 'home';
    if (!isHome) {
      document.body.appendChild(fab);
    }
    document.body.appendChild(backdrop);

    fab.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    backdrop.addEventListener('click', function (ev) {
      if (ev.target === backdrop) close();
    });
    input.addEventListener('input', function () {
      activeIndex = 0;
      renderList(input.value);
    });
    input.addEventListener('keydown', onInputKey);
  }

  function renderList(query) {
    var q = (query || '').trim().toLowerCase();
    var here = currentPageId();
    var recentIds = readJson(RECENT_KEY, []);
    if (!Array.isArray(recentIds)) recentIds = [];

    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    renderedItems = [];

    function appendGroup(label, arr, isRecent) {
      if (!arr.length) return;
      var lbl = document.createElement('div');
      lbl.className = 'qs-group-lbl';
      lbl.textContent = label;
      listEl.appendChild(lbl);
      arr.forEach(function (it) {
        var idx = renderedItems.length;
        renderedItems.push(it);
        var btn = document.createElement('a');
        btn.className = 'qs-item' + (idx === activeIndex ? ' is-active' : '');
        btn.href = resolveHref(it.path);
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');
        btn.dataset.qsIdx = String(idx);

        var ic = document.createElement('span');
        ic.className = 'qs-item-ic';
        ic.setAttribute('aria-hidden', 'true');
        ic.textContent = it.icon;

        var body = document.createElement('span');
        body.className = 'qs-item-body';
        var t = document.createElement('div');
        t.className = 'qs-item-title';
        t.textContent = it.title;
        var d = document.createElement('div');
        d.className = 'qs-item-desc';
        d.textContent = it.desc;
        body.appendChild(t);
        body.appendChild(d);

        btn.appendChild(ic);
        btn.appendChild(body);
        if (it.id === here) {
          var badge = document.createElement('span');
          badge.className = 'qs-item-badge';
          badge.textContent = 'อยู่หน้านี้';
          btn.appendChild(badge);
        } else if (isRecent) {
          var rBadge = document.createElement('span');
          rBadge.className = 'qs-item-badge';
          rBadge.textContent = 'ล่าสุด';
          btn.appendChild(rBadge);
        }

        btn.addEventListener('pointerenter', function () {
          setActive(idx);
        });
        btn.addEventListener('click', function (ev) {
          recordRecent(it.id);
          if (it.id === 'randomizer' && decodeURIComponent(location.pathname).indexOf('ระบบวิชาการ') !== -1) {
            ev.preventDefault();
            location.hash = '#randomizer';
            activateHashTab();
            close();
          }
        });
        listEl.appendChild(btn);
      });
    }

    if (!q) {
      var recents = recentIds
        .filter(function (id) { return id !== here; })
        .map(function (id) { return ITEMS.find(function (x) { return x.id === id; }); })
        .filter(Boolean);
      appendGroup('ใช้งานล่าสุด', recents, true);
      appendGroup('ทุกระบบงาน', ITEMS.filter(function (x) {
        return !recents.some(function (r) { return r.id === x.id; });
      }), false);
    } else {
      var filtered = ITEMS.filter(function (it) {
        var hay = (it.title + ' ' + it.desc + ' ' + it.kw).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
      if (!filtered.length) {
        var empty = document.createElement('div');
        empty.className = 'qs-empty';
        empty.textContent = 'ไม่พบระบบที่ตรงกับ “' + query.trim() + '”';
        listEl.appendChild(empty);
        return;
      }
      appendGroup('ผลการค้นหา', filtered, false);
    }
  }

  function setActive(idx) {
    if (!renderedItems.length) return;
    activeIndex = (idx + renderedItems.length) % renderedItems.length;
    var nodes = listEl.querySelectorAll('.qs-item');
    nodes.forEach(function (n, i) {
      var on = i === activeIndex;
      n.classList.toggle('is-active', on);
      n.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' });
    });
  }

  function onInputKey(ev) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setActive(activeIndex + 1);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setActive(activeIndex - 1);
    } else if (ev.key === 'Enter' && renderedItems[activeIndex]) {
      ev.preventDefault();
      var target = listEl.querySelectorAll('.qs-item')[activeIndex];
      if (target) target.click();
    }
  }

  function open() {
    if (!backdrop || !backdrop.hidden) return;
    lastFocused = document.activeElement;
    activeIndex = 0;
    input.value = '';
    renderList('');
    backdrop.hidden = false;
    setTimeout(function () { input.focus(); }, 20);
  }

  function close() {
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    if (lastFocused && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus(); } catch (e) {}
    }
  }

  window.btcOpenQuickSwitcher = open;

  // รองรับปุ่ม [data-open-qs] ใน Topbar ทุกหน้าแบบ strict CSP (ไม่ต้องใช้ onclick)
  document.addEventListener('click', function (ev) {
    var trigger = ev.target && ev.target.closest ? ev.target.closest('[data-open-qs]') : null;
    if (trigger) {
      ev.preventDefault();
      open();
    }
  });

  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      if (backdrop && !backdrop.hidden) close();
      else open();
    } else if (ev.key === 'Escape' && backdrop && !backdrop.hidden) {
      ev.preventDefault();
      close();
    } else if (ev.key === 'Tab' && backdrop && !backdrop.hidden) {
      var focusables = dialog.querySelectorAll('input, button, a[href]');
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  });

  function init() {
    recordRecent(currentPageId());
    buildUI();
    activateHashTab();
    setupClassroomMemory();
  }

  window.addEventListener('hashchange', activateHashTab);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
