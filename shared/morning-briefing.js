// =====================================================================
// morning-briefing.js — แถบ "งานประจำของฉัน" (ยุบรวม งานวันนี้ + ปุ่มลัด ไม่ซ้ำซ้อน)
// - ไม่ยัดงานที่ไม่ใช่หน้าที่ (ตั้งต้นตามระบบที่เปิดใช้งานจริงล่าสุด หรือเลือกปักหมุดเองได้)
// - แจ้งเตือนร่างหนังสือสารบัญค้าง เฉพาะเมื่อมีร่างค้างจริงในเครื่องนี้เท่านั้น
// - CSP-safe (script-src 'self', zero inline handlers)
// =====================================================================
(function () {
  if (window.__btcMorningBriefingLoaded) return;
  window.__btcMorningBriefingLoaded = true;

  var PINS_KEY = 'btc_my_pins_v1';
  var RECENT_KEY = 'btc_qs_recent_v1';
  var CLASSROOM_KEY = 'btc_last_classroom_v1';
  var DRAFT_KEY = 'btc_draft_sarabun_v1';

  var ALL_TOOLS = [
    { id: 'attendance', icon: '⏱️', label: 'ลงเวลา',        href: 'ระบบลงเวลา/index.html' },
    { id: 'randomizer', icon: '🎲', label: 'สุ่มรายชื่อ 3D', href: 'ระบบวิชาการ/index.html#randomizer' },
    { id: 'academic',   icon: '📚', label: 'ตารางสอน',      href: 'ระบบวิชาการ/index.html' },
    { id: 'savings',    icon: '💰', label: 'ออมทรัพย์',     href: 'ระบบออมทรัพย์/index.html' },
    { id: 'budget',     icon: '🗂️', label: 'การเงินพัสดุ',  href: 'ระบบบริหารงาน/index.html' },
    { id: 'sarabun',    icon: '📄', label: 'งานสารบรรณ',    href: 'ระบบสารบัญ/index.html' },
    { id: 'bus',        icon: '🚌', label: 'ค่ารถนักเรียน', href: 'ระบบค่ารถ/index.html' },
    { id: 'care',       icon: '💗', label: 'ดูแลช่วยเหลือ', href: 'ระบบดูแลช่วยเหลือนักเรียน/index.html' },
    { id: 'staff',      icon: '👥', label: 'ทำเนียบบุคลากร', href: 'ทำเนียบบุคลากร/index.html' }
  ];

  var DEFAULT_PINS = ['attendance', 'randomizer', 'academic', 'savings'];
  var pickerOpen = false;

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function hasValidTool(id) {
    return ALL_TOOLS.some(function (t) { return t.id === id; });
  }

  function getActivePins() {
    var saved = readJson(PINS_KEY, null);
    if (Array.isArray(saved)) {
      return saved.filter(hasValidTool);
    }
    // ถ้ายังไม่เคยตั้งค่าเอง ให้อิงจากระบบที่เปิดใช้งานจริงล่าสุดก่อน แล้วค่อยเติมค่าตั้งต้นงานครูทั่วไป (ไม่บังคับสารบรรณ)
    var recent = readJson(RECENT_KEY, []);
    var auto = [];
    if (Array.isArray(recent)) {
      recent.forEach(function (id) {
        if (id !== 'home' && hasValidTool(id) && auto.indexOf(id) === -1) auto.push(id);
      });
    }
    DEFAULT_PINS.forEach(function (id) {
      if (auto.length < 4 && auto.indexOf(id) === -1) auto.push(id);
    });
    return auto;
  }

  function hasSarabunDraft() {
    var draft = readJson(DRAFT_KEY, null);
    return !!(draft && draft.data && Object.keys(draft.data).length && (Date.now() - (draft.ts || 0)) < 7 * 24 * 3600 * 1000);
  }

  function getLastClassroom() {
    try { return localStorage.getItem(CLASSROOM_KEY) || ''; } catch (e) { return ''; }
  }

  function togglePin(id) {
    var cur = getActivePins().slice();
    var idx = cur.indexOf(id);
    if (idx !== -1) cur.splice(idx, 1);
    else cur.push(id);
    writeJson(PINS_KEY, cur);
    render();
  }

  function render() {
    var bar = document.getElementById('my-pins-bar');
    if (!bar) return;
    while (bar.firstChild) bar.removeChild(bar.firstChild);

    var pins = getActivePins();
    var lastRoom = getLastClassroom();
    var draftPending = hasSarabunDraft();

    var topHead = document.createElement('div');
    topHead.className = 'mp-bar-head';
    var topLbl = document.createElement('span');
    topLbl.className = 'mp-bar-label';
    topLbl.textContent = 'งานประจำของฉัน';

    var editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'mp-edit-btn';
    editBtn.setAttribute('aria-expanded', pickerOpen ? 'true' : 'false');
    editBtn.textContent = pickerOpen ? '✕ ปิดตั้งค่า' : '⚙️ เลือกงาน';
    editBtn.addEventListener('click', function () {
      pickerOpen = !pickerOpen;
      render();
    });
    topHead.appendChild(topLbl);
    topHead.appendChild(editBtn);
    bar.appendChild(topHead);

    var row = document.createElement('div');
    row.className = 'mp-row';

    // แจ้งเตือนร่างหนังสือค้าง: โผล่เฉพาะเมื่อเครื่องนี้พิมพ์ร่างสารบัญค้างไว้จริงเท่านั้น
    if (draftPending) {
      var draftLink = document.createElement('a');
      draftLink.className = 'mp-pill mp-pill--alert';
      draftLink.href = 'ระบบสารบัญ/index.html';
      draftLink.textContent = '📝 มีร่างสารบรรณค้างอยู่ · ทำต่อ';
      row.appendChild(draftLink);
    }

    pins.forEach(function (id) {
      if (draftPending && id === 'sarabun') return; // ไม่แสดงซ้ำกับป้ายร่างค้างด้านหน้า
      var tool = ALL_TOOLS.find(function (t) { return t.id === id; });
      if (!tool) return;
      var a = document.createElement('a');
      a.className = 'mp-pill';
      a.href = tool.href;

      var ic = document.createElement('span');
      ic.setAttribute('aria-hidden', 'true');
      ic.textContent = tool.icon;
      var lbl = document.createElement('span');
      lbl.textContent = tool.label;
      a.appendChild(ic);
      a.appendChild(lbl);

      if (tool.id === 'randomizer' && lastRoom) {
        var tag = document.createElement('span');
        tag.className = 'mp-sub-tag';
        tag.textContent = lastRoom;
        a.appendChild(tag);
      }
      row.appendChild(a);
    });

    if (row.firstChild) {
      bar.appendChild(row);
    }

    if (pickerOpen) {
      var picker = document.createElement('div');
      picker.className = 'mp-picker';

      var head = document.createElement('div');
      head.className = 'mp-picker-head';
      var titleWrap = document.createElement('div');
      var title = document.createElement('div');
      title.textContent = '📌 เลือกปักหมุดเฉพาะงานที่คุณรับผิดชอบ';
      var sub = document.createElement('div');
      sub.className = 'mp-picker-sub';
      sub.textContent = 'แตะเพื่อเปิด/ปิดปุ่มลัดบนหน้าแรก (บันทึกไว้ในเครื่องนี้)';
      titleWrap.appendChild(title);
      titleWrap.appendChild(sub);

      var doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'mp-done-btn';
      doneBtn.textContent = 'เสร็จสิ้น';
      doneBtn.addEventListener('click', function () {
        pickerOpen = false;
        render();
      });
      head.appendChild(titleWrap);
      head.appendChild(doneBtn);
      picker.appendChild(head);

      var grid = document.createElement('div');
      grid.className = 'mp-picker-grid';
      ALL_TOOLS.forEach(function (tool) {
        var on = pins.indexOf(tool.id) !== -1;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'mp-choice' + (on ? ' is-pinned' : '');
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.textContent = (on ? '✓ ' : '') + tool.icon + ' ' + tool.label;
        b.addEventListener('click', function () {
          togglePin(tool.id);
        });
        grid.appendChild(b);
      });
      picker.appendChild(grid);
      bar.appendChild(picker);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render, { once: true });
  } else {
    render();
  }
})();
