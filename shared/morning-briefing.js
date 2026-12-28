// =====================================================================
// morning-briefing.js — การ์ด "งานวันนี้ของคุณ" บนหน้าแรกพอร์ทัล
// แสดงเฉพาะเมื่อล็อกอินแล้ว (SchoolAuth.getSession) · CSP-safe (no inline handlers)
// =====================================================================
(function () {
  if (window.__btcMorningBriefingLoaded) return;
  window.__btcMorningBriefingLoaded = true;

  var COLLAPSE_KEY = 'btc_briefing_collapsed_v1';
  var CLASSROOM_KEY = 'btc_last_classroom_v1';
  var DRAFT_KEY = 'btc_draft_sarabun_v1';
  var SARABUN_KEY = 'sarabun.registry.v1';

  var container = null;

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function todayIsoLocal() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function getSarabunStats() {
    var today = todayIsoLocal();
    var reg = readJson(SARABUN_KEY, []);
    var todayCount = 0;
    if (Array.isArray(reg)) {
      // ฟิลด์วันที่ลงรับจริงของระบบสารบัญคือ recvDate (YYYY-MM-DD)
      todayCount = reg.filter(function (r) {
        var dt = String((r && (r.recvDate || r.createdAt || r.date)) || '');
        return dt.indexOf(today) === 0;
      }).length;
    }
    var draft = readJson(DRAFT_KEY, null);
    var hasDraft = !!(draft && draft.data && Object.keys(draft.data).length && (Date.now() - (draft.ts || 0)) < 7 * 24 * 3600 * 1000);
    return { todayCount: todayCount, totalCount: Array.isArray(reg) ? reg.length : 0, hasDraft: hasDraft };
  }

  function getDayInfo() {
    var d = new Date();
    var dow = d.getDay();
    var isWeekend = dow === 0 || dow === 6;
    var names = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    return { isWeekend: isWeekend, dayName: 'วัน' + names[dow] };
  }

  function getUserLabel(session) {
    var u = session && session.user;
    if (!u) return '';
    var meta = u.user_metadata || {};
    return String(meta.full_name || meta.name || u.email || '').trim();
  }

  function makeTile(href, icon, tag, value, sub, isAlert) {
    var a = document.createElement('a');
    a.className = 'mb-tile' + (isAlert ? ' is-alert' : '');
    a.href = href;

    var top = document.createElement('div');
    top.className = 'mb-tile-top';
    var lbl = document.createElement('span');
    lbl.textContent = icon + ' ' + tag;
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    top.appendChild(lbl);
    top.appendChild(arrow);

    var val = document.createElement('div');
    val.className = 'mb-tile-val';
    val.textContent = value;

    var s = document.createElement('div');
    s.className = 'mb-tile-sub';
    s.textContent = sub;

    a.appendChild(top);
    a.appendChild(val);
    a.appendChild(s);
    return a;
  }

  function ensureContainer() {
    if (container) return container;
    var ws = document.getElementById('staff-workspace');
    if (!ws) return null;
    container = document.createElement('section');
    container.id = 'morning-briefing-card';
    container.className = 'mb-card';
    container.setAttribute('aria-label', 'สรุปงานวันนี้ของคุณ');
    container.hidden = true;
    ws.insertBefore(container, ws.firstChild);
    return container;
  }

  function render(session) {
    var el = ensureContainer();
    if (!el) return;
    if (!session || !session.access_token) {
      el.hidden = true;
      return;
    }

    var collapsed = false;
    try { collapsed = localStorage.getItem(COLLAPSE_KEY) === '1'; } catch (e) {}
    el.classList.toggle('is-collapsed', collapsed);
    while (el.firstChild) el.removeChild(el.firstChild);

    var head = document.createElement('div');
    head.className = 'mb-head';
    var tw = document.createElement('div');
    tw.className = 'mb-title-wrap';
    var h = document.createElement('h2');
    h.className = 'mb-title';
    var dayInfo = getDayInfo();
    h.textContent = '☀️ งานวันนี้ (' + dayInfo.dayName + ')';
    tw.appendChild(h);

    var userLbl = getUserLabel(session);
    if (userLbl) {
      var pill = document.createElement('span');
      pill.className = 'mb-user-pill';
      pill.textContent = userLbl;
      tw.appendChild(pill);
    }

    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'mb-toggle';
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    toggle.textContent = collapsed ? 'แสดงสรุป' : 'ย่อไว้';
    toggle.addEventListener('click', function () {
      var next = !el.classList.contains('is-collapsed');
      el.classList.toggle('is-collapsed', next);
      toggle.setAttribute('aria-expanded', next ? 'false' : 'true');
      toggle.textContent = next ? 'แสดงสรุป' : 'ย่อไว้';
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch (e) {}
    });

    head.appendChild(tw);
    head.appendChild(toggle);
    el.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'mb-grid';

    // 1) ลงเวลาปฏิบัติงาน
    grid.appendChild(makeTile(
      'ระบบลงเวลา/index.html',
      '⏱️',
      'ลงเวลาปฏิบัติงาน',
      dayInfo.isWeekend ? 'วันหยุดสุดสัปดาห์' : 'เปิดเช็คชื่อวันนี้',
      dayInfo.isWeekend ? 'แตะเพื่อดูประวัติหรือจัดการใบลา' : 'ลงเวลาเช้า-เย็น / ตรวจใบลาที่รออนุมัติ',
      false
    ));

    // 2) สารบัญ (อิงข้อมูลจริงในเครื่อง + แจ้งเตือนร่างค้าง)
    var sb = getSarabunStats();
    grid.appendChild(makeTile(
      'ระบบสารบัญ/index.html',
      sb.hasDraft ? '📝' : '📄',
      'งานสารบัญ',
      sb.hasDraft ? 'มีร่างหนังสือค้างอยู่' : (sb.todayCount > 0 ? 'บันทึกแล้ว ' + sb.todayCount + ' เรื่อง' : 'พร้อมลงรับหนังสือ'),
      sb.hasDraft ? 'แตะเพื่อกลับมากู้คืนร่างและออกเลขต่อ' : (sb.totalCount > 0 ? 'ทะเบียนในเครื่องทั้งหมด ' + sb.totalCount + ' เรื่อง' : 'ออกเลขรับ-ส่งและแนบไฟล์สแกน'),
      sb.hasDraft
    ));

    // 3) ชั้นเรียนล่าสุด / สุ่มรายชื่อ 3D
    var lastRoom = '';
    try { lastRoom = localStorage.getItem(CLASSROOM_KEY) || ''; } catch (e) {}
    grid.appendChild(makeTile(
      'ระบบวิชาการ/index.html#randomizer',
      '🎲',
      'งานในห้องเรียน',
      lastRoom ? 'ห้องล่าสุด: ' + lastRoom : 'สุ่มรายชื่อ 3D',
      lastRoom ? 'แตะเปิดสุ่มชื่อ 3D / ตารางสอนห้องนี้' : '12 โหมดพร้อมคัทซีน + ตารางสอนแทน',
      false
    ));

    el.appendChild(grid);
    el.hidden = false;
  }

  async function refresh() {
    if (!window.SchoolAuth || typeof window.SchoolAuth.getSession !== 'function') return;
    try {
      var session = await window.SchoolAuth.getSession();
      render(session);
    } catch (e) {
      render(null);
    }
  }

  window.addEventListener('school-auth-changed', function () {
    refresh();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refresh, { once: true });
  } else {
    refresh();
  }
})();
