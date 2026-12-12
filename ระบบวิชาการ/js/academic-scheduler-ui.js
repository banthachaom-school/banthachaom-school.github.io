/* ============================================================================
   Ban Tha Cha-om Academic Scheduler UI & School-Wide Availability Matrix (v2)
   - Full 8-group OBEC subject catalog with enable/disable checkboxes + custom add
   - Live 30-period/week counter
   - 1-click Import Teachers from School Staff Directory (Supabase staff_directory)
   - Zero-typing Subject Chip Picker for Primary/Secondary subjects + Homeroom dropdown
   Strict CSP-safe (no inline handlers). Connects to AcademicScheduler & AcademicAppBridge.
   ============================================================================ */
(function (global) {
  'use strict';

  var CFG_KEY = 'academicSchedulerConfigV2';
  var SUPABASE_URL = 'https://cgwtgqyllalaogdgyxlo.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNnd3RncXlsbGFsYW9nZGd5eGxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyMDc2MDYsImV4cCI6MjA5NTc4MzYwNn0.hDZPSLM8SVsTDwjpT3-yAhxgBc6b1sX3Tay_HRfyf78';
  var HOMEROOM_OPTS = ['', 'อ.1', 'อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];

  var lastGenerated = null;
  var configState = null;
  var staffImportCache = [];
  var pickerContext = null; // { teacherIdx, field: 'primarySubjects'|'secondarySubjects' }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function defaultTeachersFromBridge() {
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    var src = (snap && snap.teachers && snap.teachers.length) ? snap.teachers : [
      { id: 't1', name: 'ครูสมชาย (คณิต)', homeroom: 'ป.4' },
      { id: 't2', name: 'ครูมาลี (ภาษาไทย)', homeroom: 'ป.1' },
      { id: 't3', name: 'ครูวิชัย (วิทย์/พลศึกษา)', homeroom: 'ป.5' },
      { id: 't4', name: 'ครูนภา (อังกฤษ/สังคม)', homeroom: 'ป.6' },
      { id: 't5', name: 'ครูสุดา (อนุบาล)', homeroom: 'อ.3' },
      { id: 't6', name: 'ครูอารี (ศิลปะ/การงาน)', homeroom: 'ป.2' }
    ];
    var defaultsByIdx = [
      { p: ['คณิตศาสตร์', 'ลูกเสือ–เนตรนารี'], s: ['วิทยาศาสตร์และเทคโนโลยี', 'วิทยาการคำนวณ/คอมพิวเตอร์', 'การงานอาชีพ'] },
      { p: ['ภาษาไทย', 'ภาษาอังกฤษ'], s: ['สังคมศึกษา ศาสนา และวัฒนธรรม', 'แนะแนว'] },
      { p: ['วิทยาศาสตร์และเทคโนโลยี', 'สุขศึกษาและพลศึกษา'], s: ['วิทยาการคำนวณ/คอมพิวเตอร์', 'ชุมนุม/ลดเวลาเรียน'] },
      { p: ['ภาษาอังกฤษ', 'สังคมศึกษา ศาสนา และวัฒนธรรม', 'ประวัติศาสตร์'], s: ['ภาษาไทย', 'แนะแนว'] },
      { p: ['กิจกรรมอนุบาล'], s: [] },
      { p: ['ศิลปะ (ทัศนศิลป์/ดนตรี/นาฏศิลป์)', 'การงานอาชีพ'], s: ['ประวัติศาสตร์', 'สุขศึกษาและพลศึกษา', 'ชุมนุม/ลดเวลาเรียน'] }
    ];
    return src.map(function (t, idx) {
      var d = defaultsByIdx[idx % defaultsByIdx.length];
      return {
        email: String(t.id || t.email || ('t' + (idx + 1))),
        name: String(t.name || t.display_name || t.id || 'ครู'),
        homeroom: String(t.homeroom || (idx === 4 ? 'อ.3' : idx === 1 ? 'ป.1' : '')),
        primarySubjects: d.p.slice(),
        secondarySubjects: d.s.slice(),
        maxPeriodsPerWeek: 24
      };
    });
  }

  function cloneDefaultSubjects() {
    var S = global.AcademicScheduler;
    return S.DEFAULT_SUBJECTS.map(function (x) { return Object.assign({}, x); });
  }

  function loadConfig() {
    var S = global.AcademicScheduler;
    var fallback = {
      subjects: cloneDefaultSubjects(),
      rooms: S.DEFAULT_ROOMS.map(function (x) { return Object.assign({}, x); }),
      teachers: defaultTeachersFromBridge()
    };
    try {
      var raw = global.localStorage.getItem(CFG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.subjects) && Array.isArray(parsed.teachers) && parsed.teachers.length) {
          return {
            subjects: parsed.subjects,
            rooms: parsed.rooms || fallback.rooms,
            teachers: parsed.teachers
          };
        }
      }
    } catch (e) {}
    return fallback;
  }

  function saveConfig() {
    try { global.localStorage.setItem(CFG_KEY, JSON.stringify(configState)); } catch (e) {}
  }

  function setAcademicMascot(pose, text) {
    var img = global.document.getElementById('acad-chaom-img');
    var msg = global.document.getElementById('acad-chaom-msg');
    if (img) img.src = '../assets/mascot/chaom-' + (pose || 'book') + '.webp';
    if (msg && text) msg.textContent = text;
  }

  function renderPreFlight() {
    var box = global.document.getElementById('sched-preflight');
    var sumPill = global.document.getElementById('sched-periods-pill');
    if (!global.AcademicScheduler) return;
    var report = global.AcademicScheduler.analyzeCapacity(configState);
    if (sumPill) {
      var over = report.periodsPerRoom > 30;
      sumPill.className = 'chip ' + (over ? 'chip-warn' : 'chip-ok');
      sumPill.textContent = 'รวมที่เลือก: ' + report.periodsPerRoom + ' / 30 คาบต่อสัปดาห์' + (over ? ' (เกินตาราง 5×6!)' : '');
    }
    if (!box) return;
    var statusHtml = report.ok
      ? '<span class="chip chip-ok">✓ พร้อมจัดตารางสอนอัตโนมัติ</span>'
      : '<span class="chip chip-warn">⚠️ พบจุดที่ควรปรับก่อนจัดตาราง</span>';
    var warnHtml = report.warnings.length
      ? '<ul style="margin:8px 0 0 18px;font-size:13px;color:var(--lg-ink-secondary);">' +
          report.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') +
        '</ul>'
      : '<p style="font-size:13px;color:var(--lg-ink-muted);margin-top:6px;">จำนวนครูและเพดานคาบสอนเพียงพอสำหรับทุกวิชา</p>';
    box.innerHTML =
      '<div class="row-flex" style="justify-content:space-between;">' +
        '<strong>Pre-Flight ตรวจความพร้อมก่อนจัดตาราง</strong>' +
        statusHtml +
      '</div>' +
      '<div style="font-size:13px;color:var(--lg-ink-muted);margin-top:4px;">คาบต่อห้อง <strong>' + report.periodsPerRoom + '/30</strong> คาบ · คาบรวมสายประถม ' +
        '<strong>' + report.totalRequired + '</strong> คาบ/สัปดาห์ · ความจุครูรวม ' +
        '<strong>' + report.totalCapacity + '</strong> คาบ/สัปดาห์</div>' +
      warnHtml;
  }

  function renderSubjectsTable() {
    var tbody = global.document.getElementById('sched-subjects-tbody');
    if (!tbody) return;
    tbody.innerHTML = configState.subjects.map(function (s, idx) {
      var on = s.enabled !== false;
      return '<tr style="' + (on ? '' : 'opacity:0.55;') + '">' +
        '<td style="text-align:center;"><input type="checkbox" class="sched-subj-en" data-idx="' + idx + '"' + (on ? ' checked' : '') + ' aria-label="เปิดใช้วิชา ' + esc(s.name) + '"></td>' +
        '<td><strong>' + esc(s.name) + '</strong>' + (s.group ? '<div style="font-size:11.5px;color:var(--lg-ink-muted);">' + esc(s.group) + '</div>' : '') + '</td>' +
        '<td><input type="number" class="inp sched-subj-p" data-idx="' + idx + '" min="0" max="10" value="' + Number(s.periodsPerWeek || 0) + '" style="width:72px;padding:6px 8px;"' + (on ? '' : ' disabled') + '></td>' +
        '<td><select class="sel sched-subj-w" data-idx="' + idx + '" style="padding:6px 8px;"' + (on ? '' : ' disabled') + '>' +
          '<option value="morning"' + (s.preferWindow === 'morning' ? ' selected' : '') + '>ช่วงเช้า (คาบ 1–3)</option>' +
          '<option value="afternoon"' + (s.preferWindow === 'afternoon' ? ' selected' : '') + '>ช่วงบ่าย (คาบ 4–6)</option>' +
          '<option value="any"' + (s.preferWindow === 'any' ? ' selected' : '') + '>ช่วงไหนก็ได้</option>' +
        '</select></td>' +
        '<td style="text-align:center;"><input type="checkbox" class="sched-subj-c" data-idx="' + idx + '"' + (s.allowCombined ? ' checked' : '') + (on ? '' : ' disabled') + ' aria-label="สอนควบหลายห้องได้"></td>' +
        '<td style="text-align:center;"><button type="button" class="btn sched-subj-del" data-idx="' + idx + '" aria-label="ลบวิชา" style="padding:4px 9px;min-height:32px;font-size:12.5px;">✕</button></td>' +
      '</tr>';
    }).join('');
  }

  function renderChipsCell(list, idx, field) {
    var items = Array.isArray(list) ? list : [];
    var chips = items.map(function (name) {
      return '<span class="sched-pill' + (field === 'primarySubjects' ? ' sched-pill-pri' : '') + '">' + esc(name) + '</span>';
    }).join('');
    return '<div class="sched-pill-wrap">' +
      (chips || '<span style="font-size:12px;color:var(--lg-ink-muted);">— ยังไม่เลือก —</span>') +
      '<button type="button" class="btn sched-pick-subj" data-idx="' + idx + '" data-field="' + field + '" style="padding:3px 10px;min-height:30px;font-size:12px;">+ เลือก</button>' +
    '</div>';
  }

  function renderTeachersTable() {
    var tbody = global.document.getElementById('sched-teachers-tbody');
    if (!tbody) return;
    if (!configState.teachers.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--lg-ink-muted);padding:16px;">ยังไม่มีรายชื่อครู — กด "📥 ดึงรายชื่อครูจากทำเนียบบุคลากร" หรือ "+ เพิ่มครูเอง"</td></tr>';
      return;
    }
    tbody.innerHTML = configState.teachers.map(function (t, idx) {
      var hrVal = String(t.homeroom || '').trim();
      var hrOpts = HOMEROOM_OPTS.map(function (rm) {
        return '<option value="' + esc(rm) + '"' + (hrVal === rm ? ' selected' : '') + '>' + (rm || 'ไม่มี') + '</option>';
      }).join('');
      if (hrVal && HOMEROOM_OPTS.indexOf(hrVal) === -1) {
        hrOpts += '<option value="' + esc(hrVal) + '" selected>' + esc(hrVal) + '</option>';
      }
      return '<tr>' +
        '<td><strong>' + esc(t.name) + '</strong></td>' +
        '<td><select class="sel sched-t-hr" data-idx="' + idx + '" style="min-width:86px;padding:6px 8px;">' + hrOpts + '</select></td>' +
        '<td>' + renderChipsCell(t.primarySubjects, idx, 'primarySubjects') + '</td>' +
        '<td>' + renderChipsCell(t.secondarySubjects, idx, 'secondarySubjects') + '</td>' +
        '<td><input type="number" class="inp sched-t-max" data-idx="' + idx + '" min="4" max="30" value="' + Number(t.maxPeriodsPerWeek || 24) + '" style="width:68px;padding:6px 8px;"></td>' +
        '<td style="text-align:center;"><button type="button" class="btn sched-t-del" data-idx="' + idx + '" aria-label="ลบครู" style="padding:4px 9px;min-height:32px;font-size:12.5px;">✕</button></td>' +
      '</tr>';
    }).join('');
  }

  // ---- Subject Picker Modal (Zero-typing chips) ----
  function openSubjectPicker(teacherIdx, field) {
    var modal = global.document.getElementById('sched-subj-picker-modal');
    var titleEl = global.document.getElementById('sched-picker-title');
    var listEl = global.document.getElementById('sched-picker-list');
    var t = configState.teachers[teacherIdx];
    if (!modal || !listEl || !t) return;

    pickerContext = { teacherIdx: teacherIdx, field: field };
    if (titleEl) {
      titleEl.textContent = (field === 'primarySubjects' ? 'เลือกวิชาเอก' : 'เลือกวิชาสอนเสริม') + ' — ' + t.name;
    }

    var current = new Set(Array.isArray(t[field]) ? t[field] : []);
    var allChoices = configState.subjects
      .filter(function (s) { return s && s.enabled !== false; })
      .map(function (s) { return s.name; });
    if (allChoices.indexOf('กิจกรรมอนุบาล') === -1) allChoices.push('กิจกรรมอนุบาล');
    // Also preserve any existing custom subject on this teacher
    current.forEach(function (name) { if (allChoices.indexOf(name) === -1) allChoices.push(name); });

    listEl.innerHTML = allChoices.map(function (name) {
      var active = current.has(name);
      return '<label class="sched-choice-chip' + (active ? ' active' : '') + '">' +
        '<input type="checkbox" class="sched-choice-chk" value="' + esc(name) + '"' + (active ? ' checked' : '') + '>' +
        '<span>' + esc(name) + '</span>' +
      '</label>';
    }).join('');

    listEl.querySelectorAll('.sched-choice-chk').forEach(function (chk) {
      chk.addEventListener('change', function () {
        chk.parentElement.classList.toggle('active', chk.checked);
      });
    });

    modal.hidden = false;
  }

  function closeSubjectPicker() {
    var modal = global.document.getElementById('sched-subj-picker-modal');
    if (modal) modal.hidden = true;
    pickerContext = null;
  }

  function saveSubjectPicker() {
    if (!pickerContext) return;
    var listEl = global.document.getElementById('sched-picker-list');
    var t = configState.teachers[pickerContext.teacherIdx];
    if (!listEl || !t) return;
    var picked = [];
    listEl.querySelectorAll('.sched-choice-chk:checked').forEach(function (chk) {
      picked.push(chk.value);
    });
    t[pickerContext.field] = picked;
    saveConfig();
    renderTeachersTable();
    renderPreFlight();
    closeSubjectPicker();
  }

  // ---- Import Teachers from School Staff Directory (Supabase staff_directory) ----
  async function openStaffImportModal() {
    var modal = global.document.getElementById('sched-staff-modal');
    var body = global.document.getElementById('sched-staff-list');
    var errEl = global.document.getElementById('sched-staff-err');
    if (!modal || !body) return;
    if (errEl) errEl.textContent = '';
    body.innerHTML = '<div style="text-align:center;padding:20px;color:var(--lg-ink-muted);">⏳ กำลังดึงรายชื่อครูจากทำเนียบบุคลากรโรงเรียน...</div>';
    modal.hidden = false;

    try {
      var res = await global.fetch(
        SUPABASE_URL + '/rest/v1/staff_directory?select=id,full_name,position,subject_group,homeroom_class,is_active&is_active=eq.true&order=display_order.asc,full_name.asc',
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY } }
      );
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var rows = await res.json();
      staffImportCache = Array.isArray(rows) ? rows : [];
      if (!staffImportCache.length) {
        body.innerHTML = '<div style="text-align:center;padding:18px;color:var(--lg-ink-muted);">ยังไม่พบรายชื่อบุคลากรในทำเนียบ</div>';
        return;
      }
      var S = global.AcademicScheduler;
      var existingNames = new Set((configState.teachers || []).map(function (t) { return String(t.name || '').trim(); }));
      body.innerHTML = staffImportCache.map(function (st, idx) {
        var nonTeach = S.isNonTeachingStaff(st);
        var mapped = S.mapStaffGroupToSubjects(st.subject_group, st.position);
        var hr = String(st.homeroom_class || '').trim();
        var checked = !nonTeach;
        var alreadyIn = existingNames.has(String(st.full_name || '').trim());
        return '<label style="display:flex;align-items:flex-start;gap:10px;padding:8px 10px;border-bottom:1px solid var(--lg-hairline);cursor:pointer;">' +
          '<input type="checkbox" class="sched-staff-chk" data-idx="' + idx + '"' + (checked ? ' checked' : '') + ' style="margin-top:4px;">' +
          '<div style="flex:1;min-width:0;">' +
            '<div><strong>' + esc(st.full_name) + '</strong>' +
              (hr ? ' <span class="chip chip-ok" style="font-size:11px;padding:1px 7px;">ประจำชั้น ' + esc(hr) + '</span>' : '') +
              (nonTeach ? ' <span class="chip chip-warn" style="font-size:11px;padding:1px 7px;">ไม่ใช่สายผู้สอน</span>' : '') +
              (alreadyIn ? ' <span style="font-size:11px;color:var(--lg-ink-muted);">(มีในตารางแล้ว)</span>' : '') +
            '</div>' +
            '<div style="font-size:12px;color:var(--lg-ink-muted);margin-top:2px;">' +
              esc(st.position || '—') +
              (st.subject_group ? (' · ' + esc(st.subject_group)) : '') +
              (mapped.length ? (' → <b>วิชาเอก: ' + esc(mapped.join(', ')) + '</b>') : '') +
            '</div>' +
          '</div>' +
        '</label>';
      }).join('');
    } catch (e) {
      if (errEl) errEl.textContent = 'ดึงรายชื่อจากทำเนียบบุคลากรไม่สำเร็จ: ' + ((e && e.message) || 'กรุณาตรวจสอบอินเทอร์เน็ต');
      body.innerHTML = '';
    }
  }

  function closeStaffImportModal() {
    var modal = global.document.getElementById('sched-staff-modal');
    if (modal) modal.hidden = true;
  }

  function applyStaffImport(replaceExisting) {
    var body = global.document.getElementById('sched-staff-list');
    if (!body) return;
    var S = global.AcademicScheduler;
    var picked = [];
    body.querySelectorAll('.sched-staff-chk:checked').forEach(function (chk) {
      var st = staffImportCache[Number(chk.getAttribute('data-idx'))];
      if (!st || !st.full_name) return;
      var hr = String(st.homeroom_class || '').trim();
      var mapped = S.mapStaffGroupToSubjects(st.subject_group, st.position);
      if (hr.startsWith('อ.') && mapped.indexOf('กิจกรรมอนุบาล') === -1) mapped.push('กิจกรรมอนุบาล');
      picked.push({
        email: 'staff:' + String(st.id || st.full_name),
        name: String(st.full_name).trim(),
        homeroom: hr,
        primarySubjects: mapped,
        secondarySubjects: [],
        maxPeriodsPerWeek: 24
      });
    });
    if (!picked.length) return;

    if (replaceExisting) {
      configState.teachers = picked;
    } else {
      var byKey = {};
      configState.teachers.forEach(function (t) { byKey[String(t.name || '').trim()] = t; });
      picked.forEach(function (t) {
        if (!byKey[t.name]) configState.teachers.push(t);
      });
    }
    saveConfig();
    renderTeachersTable();
    renderPreFlight();
    closeStaffImportModal();
    setAcademicMascot('cheer', 'นำเข้ารายชื่อครูจากทำเนียบบุคลากรแล้ว ' + picked.length + ' ท่าน! กด "+ เลือก" เพื่อเพิ่มวิชาสอนเสริมได้เลยครับ');
  }

  function teacherNameMap() {
    var map = {};
    (configState.teachers || []).forEach(function (t) { map[t.email] = t.name; });
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    if (snap && snap.teachers) {
      snap.teachers.forEach(function (t) { map[t.id] = t.name || t.display_name || t.id; });
    }
    return map;
  }

  function renderGeneratedGrid() {
    var wrap = global.document.getElementById('sched-grid-area');
    var roomSel = global.document.getElementById('sched-view-room');
    if (!wrap || !lastGenerated) return;
    var S = global.AcademicScheduler;
    var room = roomSel ? roomSel.value : 'ป.4';
    var tMap = teacherNameMap();
    var isKg = room.startsWith('อ.');
    var slots = isKg ? S.KG_SLOTS : S.PRIMARY_SLOTS;

    var lookup = {};
    lastGenerated.entries.forEach(function (e) {
      if (e.classroom === room) lookup[e.day_of_week + '|' + e.slot_code] = e;
    });

    var headCells = slots.map(function (s) { return '<th>' + esc(s) + '</th>'; }).join('');
    var rows = S.DAYS.map(function (day) {
      var cells = slots.map(function (slot) {
        var e = lookup[day + '|' + slot];
        if (!e) return '<td style="color:var(--lg-ink-faint);">— ว่าง —</td>';
        return '<td class="sched-cell-filled"><strong>' + esc(e.subject_name) + '</strong><div style="font-size:12px;color:var(--lg-ink-muted);">' + esc(tMap[e.teacher_email] || e.teacher_email) + '</div></td>';
      }).join('');
      return '<tr><th>' + esc(S.DAY_NAMES[day]) + '</th>' + cells + '</tr>';
    }).join('');

    var st = lastGenerated.stats;
    wrap.innerHTML =
      '<div class="row-flex" style="margin-bottom:10px;justify-content:space-between;">' +
        '<div style="font-size:13.5px;">จัดลงตารางได้ <strong>' + st.placedCount + '/' + st.totalRequested + '</strong> คาบ ' +
          '(ตรงเอก ' + st.primaryMatches + ' · สอนเสริม ' + st.secondaryMatches + ' · ตรงช่วงเวลา ' + st.windowMatches + ')</div>' +
        (lastGenerated.unplaced.length
          ? '<span class="chip chip-warn">ยังจัดไม่ลง ' + lastGenerated.unplaced.length + ' คาบ</span>'
          : '<span class="chip chip-ok">✓ ครบทุกคาบไม่มีชน</span>') +
      '</div>' +
      '<div class="table-scroll"><table><thead><tr><th>วัน / คาบ</th>' + headCells + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderAvailabilityMatrix() {
    var box = global.document.getElementById('sub-availability-matrix');
    if (!box || !global.AcademicScheduler || !global.AcademicAppBridge) return;
    var snap = global.AcademicAppBridge.getSnapshot();
    var S = global.AcademicScheduler;
    var dateInput = global.document.getElementById('sub-date');
    var dt = dateInput && dateInput.value ? new Date(dateInput.value + 'T00:00:00') : new Date();
    var dow = dt.getDay();
    if (dow < 1 || dow > 5) dow = 1;

    var teachers = (snap.teachers || []).map(function (t) {
      return { email: t.id, name: t.name || t.display_name || t.id, homeroom: t.homeroom || '' };
    });
    if (!teachers.length) {
      box.innerHTML = '<p style="font-size:13px;color:var(--lg-ink-muted);">กด "โหลดข้อมูลตัวอย่าง" หรือเพิ่มรายชื่อครูเพื่อดูผังครูว่างทั้งโรงเรียน</p>';
      return;
    }

    var timetable = (snap.timetable || []).map(function (e) {
      return { day_of_week: e.day_of_week, slot_code: e.slot_code, classroom: e.classroom, teacher_email: e.teacher_id };
    });
    var dutyBlocks = (snap.dutyBlocks || []).map(function (d) {
      return { day_of_week: d.day_of_week, slot_code: d.slot_code, teacher_email: d.teacher_id };
    });
    var absentEmails = (snap.absentTeachers || []).map(function (a) { return a.teacher_id; });
    var assignments = [];
    var prefix = snap.dateKey + '|';
    Object.keys(snap.assignments || {}).forEach(function (k) {
      if (k.indexOf(prefix) !== 0) return;
      var parts = k.split('|');
      var a = snap.assignments[k];
      if (a && a.substitute_teacher_id) {
        assignments.push({ slot_code: parts[2], classroom: parts[3], substitute_email: a.substitute_teacher_id });
      }
    });

    var matrix = S.buildAvailabilityMatrix({
      dayOfWeek: dow,
      teachers: teachers,
      timetable: timetable,
      absentEmails: absentEmails,
      dutyBlocks: dutyBlocks,
      assignments: assignments
    });

    var rows = matrix.map(function (row) {
      var tds = row.cells.map(function (c) {
        return '<td class="mtx-cell mtx-' + esc(c.state) + '">' + esc(c.label) + '</td>';
      }).join('');
      return '<tr><td style="text-align:left;font-weight:700;">' + esc(row.name) + '</td>' + tds + '</tr>';
    }).join('');

    box.innerHTML =
      '<div class="row-flex" style="justify-content:space-between;margin-bottom:8px;">' +
        '<strong>ผังครูว่างทั้งโรงเรียน (วัน' + esc(S.DAY_NAMES[dow]) + ')</strong>' +
        '<span style="font-size:12px;color:var(--lg-ink-muted);">เขียว = ว่างพร้อมสอนแทน · แดง = ลา · เหลือง = เวรครัว</span>' +
      '</div>' +
      '<div class="table-scroll"><table><thead><tr><th style="text-align:left;">ครูผู้สอน</th><th>ค.1</th><th>ค.2</th><th>ค.3</th><th>ค.4</th><th>ค.5</th><th>ค.6</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }

  function wire() {
    if (!global.AcademicScheduler) return;
    var doc = global.document;
    configState = loadConfig();
    renderSubjectsTable();
    renderTeachersTable();
    renderPreFlight();
    renderAvailabilityMatrix();

    var subjTbody = doc.getElementById('sched-subjects-tbody');
    if (subjTbody) {
      subjTbody.addEventListener('change', function (e) {
        var idx = Number(e.target.getAttribute('data-idx'));
        if (!Number.isInteger(idx) || !configState.subjects[idx]) return;
        if (e.target.classList.contains('sched-subj-en')) {
          configState.subjects[idx].enabled = !!e.target.checked;
          renderSubjectsTable();
        }
        if (e.target.classList.contains('sched-subj-p')) configState.subjects[idx].periodsPerWeek = Math.max(0, Number(e.target.value) || 0);
        if (e.target.classList.contains('sched-subj-w')) configState.subjects[idx].preferWindow = e.target.value;
        if (e.target.classList.contains('sched-subj-c')) configState.subjects[idx].allowCombined = !!e.target.checked;
        saveConfig();
        renderPreFlight();
      });
      subjTbody.addEventListener('click', function (e) {
        var btn = e.target.closest('.sched-subj-del');
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-idx'));
        if (!Number.isInteger(idx) || !configState.subjects[idx]) return;
        configState.subjects.splice(idx, 1);
        saveConfig();
        renderSubjectsTable();
        renderPreFlight();
      });
    }

    var addSubjBtn = doc.getElementById('btn-sched-add-subj');
    if (addSubjBtn) {
      addSubjBtn.addEventListener('click', function () {
        var nameEl = doc.getElementById('sched-new-subj-name');
        var perEl = doc.getElementById('sched-new-subj-periods');
        var winEl = doc.getElementById('sched-new-subj-window');
        var name = nameEl ? nameEl.value.trim() : '';
        if (!name) return;
        var exists = configState.subjects.some(function (s) { return String(s.name || '').trim() === name; });
        if (exists) {
          configState.subjects.forEach(function (s) { if (String(s.name || '').trim() === name) s.enabled = true; });
        } else {
          configState.subjects.push({
            name: name,
            group: 'รายวิชาเพิ่มเติม',
            periodsPerWeek: Math.max(1, Math.min(10, Number(perEl && perEl.value) || 1)),
            preferWindow: (winEl && winEl.value) || 'any',
            allowCombined: false,
            enabled: true
          });
        }
        if (nameEl) nameEl.value = '';
        saveConfig();
        renderSubjectsTable();
        renderPreFlight();
      });
    }

    var resetSubjBtn = doc.getElementById('btn-sched-reset-subj');
    if (resetSubjBtn) {
      resetSubjBtn.addEventListener('click', function () {
        configState.subjects = cloneDefaultSubjects();
        saveConfig();
        renderSubjectsTable();
        renderPreFlight();
      });
    }

    var teachTbody = doc.getElementById('sched-teachers-tbody');
    if (teachTbody) {
      teachTbody.addEventListener('change', function (e) {
        var idx = Number(e.target.getAttribute('data-idx'));
        if (!Number.isInteger(idx) || !configState.teachers[idx]) return;
        if (e.target.classList.contains('sched-t-hr')) configState.teachers[idx].homeroom = e.target.value.trim();
        if (e.target.classList.contains('sched-t-max')) configState.teachers[idx].maxPeriodsPerWeek = Math.max(1, Number(e.target.value) || 22);
        saveConfig();
        renderPreFlight();
      });
      teachTbody.addEventListener('click', function (e) {
        var pickBtn = e.target.closest('.sched-pick-subj');
        if (pickBtn) {
          openSubjectPicker(Number(pickBtn.getAttribute('data-idx')), pickBtn.getAttribute('data-field'));
          return;
        }
        var delBtn = e.target.closest('.sched-t-del');
        if (delBtn) {
          var idx = Number(delBtn.getAttribute('data-idx'));
          if (!Number.isInteger(idx) || !configState.teachers[idx]) return;
          configState.teachers.splice(idx, 1);
          saveConfig();
          renderTeachersTable();
          renderPreFlight();
        }
      });
    }

    var addTeacherBtn = doc.getElementById('btn-sched-add-teacher');
    if (addTeacherBtn) {
      addTeacherBtn.addEventListener('click', function () {
        var nameEl = doc.getElementById('sched-new-teacher-name');
        var hrEl = doc.getElementById('sched-new-teacher-hr');
        var name = nameEl ? nameEl.value.trim() : '';
        if (!name) return;
        configState.teachers.push({
          email: 'custom:' + Date.now() + ':' + configState.teachers.length,
          name: name,
          homeroom: (hrEl && hrEl.value) || '',
          primarySubjects: [],
          secondarySubjects: [],
          maxPeriodsPerWeek: 24
        });
        if (nameEl) nameEl.value = '';
        saveConfig();
        renderTeachersTable();
        renderPreFlight();
      });
    }

    var importStaffBtn = doc.getElementById('btn-sched-import-staff');
    if (importStaffBtn) importStaffBtn.addEventListener('click', openStaffImportModal);

    var staffModal = doc.getElementById('sched-staff-modal');
    if (staffModal) {
      staffModal.addEventListener('click', function (e) { if (e.target === staffModal) closeStaffImportModal(); });
      doc.querySelectorAll('[data-sched-staff-close]').forEach(function (b) { b.addEventListener('click', closeStaffImportModal); });
      var repBtn = doc.getElementById('btn-sched-staff-replace');
      if (repBtn) repBtn.addEventListener('click', function () { applyStaffImport(true); });
      var addBtn = doc.getElementById('btn-sched-staff-append');
      if (addBtn) addBtn.addEventListener('click', function () { applyStaffImport(false); });
    }

    var pickerModal = doc.getElementById('sched-subj-picker-modal');
    if (pickerModal) {
      pickerModal.addEventListener('click', function (e) { if (e.target === pickerModal) closeSubjectPicker(); });
      doc.querySelectorAll('[data-sched-picker-close]').forEach(function (b) { b.addEventListener('click', closeSubjectPicker); });
      var savePick = doc.getElementById('btn-sched-picker-save');
      if (savePick) savePick.addEventListener('click', saveSubjectPicker);
    }

    var btnGen = doc.getElementById('btn-sched-generate');
    if (btnGen) {
      btnGen.addEventListener('click', function () {
        var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
        var dutyBlocks = (snap && snap.dutyBlocks ? snap.dutyBlocks : []).map(function (d) {
          return { teacher_email: d.teacher_id, day_of_week: d.day_of_week, slot_code: d.slot_code };
        });
        lastGenerated = global.AcademicScheduler.generateTimetable({
          academicYear: (snap && snap.academicYear) || '2569',
          term: '2',
          teachers: configState.teachers,
          rooms: configState.rooms,
          subjects: configState.subjects,
          dutyBlocks: dutyBlocks
        });
        renderGeneratedGrid();
        var applyBtn = doc.getElementById('btn-sched-apply');
        if (applyBtn) applyBtn.disabled = false;
        setAcademicMascot('cheer', 'เย้! จัดตารางสอนอัตโนมัติได้ ' + lastGenerated.stats.placedCount + ' คาบ ตรวจดูตามห้องแล้วกดนำไปใช้งานได้เลยครับ!');
        if (global.ChaomMascot && !lastGenerated.unplaced.length) global.ChaomMascot.celebrate();
      });
    }

    var roomSel = doc.getElementById('sched-view-room');
    if (roomSel) roomSel.addEventListener('change', renderGeneratedGrid);

    var btnApply = doc.getElementById('btn-sched-apply');
    if (btnApply) {
      btnApply.addEventListener('click', function () {
        if (!lastGenerated || !global.AcademicAppBridge) return;
        global.AcademicAppBridge.applyGeneratedTimetable(lastGenerated.entries);
        setAcademicMascot('cheer', 'บันทึกตารางสอนหลักเรียบร้อย! ระบบจัดสอนแทนดึงตารางใหม่นี้ไปใช้ทันทีครับ');
      });
    }

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (staffModal && !staffModal.hidden) closeStaffImportModal();
        if (pickerModal && !pickerModal.hidden) closeSubjectPicker();
      }
    });

    global.addEventListener('academic:statechange', renderAvailabilityMatrix);
  }

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', wire);
    } else {
      wire();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
