/* ============================================================================
   Ban Tha Cha-om Academic Scheduler UI & School-Wide Availability Matrix
   Strict CSP-safe (no inline handlers). Connects to AcademicScheduler & AcademicAppBridge.
   ============================================================================ */
(function (global) {
  'use strict';

  var CFG_KEY = 'academicSchedulerConfigV1';
  var lastGenerated = null;
  var configState = null;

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
      { p: ['คณิตศาสตร์', 'ลูกเสือ/ชุมนุม'], s: ['วิทยาศาสตร์', 'การงานอาชีพ'] },
      { p: ['ภาษาไทย', 'ภาษาอังกฤษ'], s: ['สังคมศึกษา', 'ศิลปะ/ดนตรี'] },
      { p: ['วิทยาศาสตร์', 'สุขศึกษา/พลศึกษา'], s: ['คณิตศาสตร์', 'ลูกเสือ/ชุมนุม'] },
      { p: ['ภาษาอังกฤษ', 'สังคมศึกษา'], s: ['ภาษาไทย', 'การงานอาชีพ'] },
      { p: ['กิจกรรมอนุบาล'], s: [] },
      { p: ['ศิลปะ/ดนตรี', 'การงานอาชีพ'], s: ['สังคมศึกษา', 'สุขศึกษา/พลศึกษา', 'ลูกเสือ/ชุมนุม'] }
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

  function loadConfig() {
    var S = global.AcademicScheduler;
    var fallback = {
      subjects: S.DEFAULT_SUBJECTS.map(function (x) { return Object.assign({}, x); }),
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
    if (!box || !global.AcademicScheduler) return;
    var report = global.AcademicScheduler.analyzeCapacity(configState);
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
      '<div style="font-size:13px;color:var(--lg-ink-muted);margin-top:4px;">คาบเรียนสายประถมทั้งหมด ' +
        '<strong>' + report.totalRequired + '</strong> คาบ/สัปดาห์ · ความจุครูสายประถมรวม ' +
        '<strong>' + report.totalCapacity + '</strong> คาบ/สัปดาห์</div>' +
      warnHtml;
  }

  function renderSubjectsTable() {
    var tbody = global.document.getElementById('sched-subjects-tbody');
    if (!tbody) return;
    tbody.innerHTML = configState.subjects.map(function (s, idx) {
      return '<tr>' +
        '<td><strong>' + esc(s.name) + '</strong></td>' +
        '<td><input type="number" class="inp sched-subj-p" data-idx="' + idx + '" min="0" max="10" value="' + Number(s.periodsPerWeek || 0) + '" style="width:76px;padding:6px 8px;"></td>' +
        '<td><select class="sel sched-subj-w" data-idx="' + idx + '" style="padding:6px 8px;">' +
          '<option value="morning"' + (s.preferWindow === 'morning' ? ' selected' : '') + '>ช่วงเช้า (คาบ 1–3)</option>' +
          '<option value="afternoon"' + (s.preferWindow === 'afternoon' ? ' selected' : '') + '>ช่วงบ่าย (คาบ 4–6)</option>' +
          '<option value="any"' + (s.preferWindow === 'any' ? ' selected' : '') + '>ช่วงไหนก็ได้</option>' +
        '</select></td>' +
        '<td style="text-align:center;"><input type="checkbox" class="sched-subj-c" data-idx="' + idx + '"' + (s.allowCombined ? ' checked' : '') + ' aria-label="สอนควบหลายห้องได้"></td>' +
      '</tr>';
    }).join('');
  }

  function renderTeachersTable() {
    var tbody = global.document.getElementById('sched-teachers-tbody');
    if (!tbody) return;
    tbody.innerHTML = configState.teachers.map(function (t, idx) {
      return '<tr>' +
        '<td><strong>' + esc(t.name) + '</strong></td>' +
        '<td><input type="text" class="inp sched-t-hr" data-idx="' + idx + '" value="' + esc(t.homeroom || '') + '" placeholder="เช่น ป.1, อ.3" style="width:78px;padding:6px 8px;"></td>' +
        '<td><input type="text" class="inp sched-t-pri" data-idx="' + idx + '" value="' + esc((t.primarySubjects || []).join(', ')) + '" placeholder="เช่น คณิตศาสตร์, ภาษาไทย" style="min-width:160px;padding:6px 8px;"></td>' +
        '<td><input type="text" class="inp sched-t-sec" data-idx="' + idx + '" value="' + esc((t.secondarySubjects || []).join(', ')) + '" placeholder="วิชาสอนเสริม" style="min-width:150px;padding:6px 8px;"></td>' +
        '<td><input type="number" class="inp sched-t-max" data-idx="' + idx + '" min="4" max="30" value="' + Number(t.maxPeriodsPerWeek || 24) + '" style="width:72px;padding:6px 8px;"></td>' +
      '</tr>';
    }).join('');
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
    configState = loadConfig();
    renderSubjectsTable();
    renderTeachersTable();
    renderPreFlight();
    renderAvailabilityMatrix();

    var subjTbody = global.document.getElementById('sched-subjects-tbody');
    if (subjTbody) {
      subjTbody.addEventListener('change', function (e) {
        var idx = Number(e.target.getAttribute('data-idx'));
        if (!Number.isInteger(idx) || !configState.subjects[idx]) return;
        if (e.target.classList.contains('sched-subj-p')) configState.subjects[idx].periodsPerWeek = Math.max(0, Number(e.target.value) || 0);
        if (e.target.classList.contains('sched-subj-w')) configState.subjects[idx].preferWindow = e.target.value;
        if (e.target.classList.contains('sched-subj-c')) configState.subjects[idx].allowCombined = !!e.target.checked;
        saveConfig();
        renderPreFlight();
      });
    }

    var teachTbody = global.document.getElementById('sched-teachers-tbody');
    if (teachTbody) {
      teachTbody.addEventListener('change', function (e) {
        var idx = Number(e.target.getAttribute('data-idx'));
        if (!Number.isInteger(idx) || !configState.teachers[idx]) return;
        if (e.target.classList.contains('sched-t-hr')) configState.teachers[idx].homeroom = e.target.value.trim();
        if (e.target.classList.contains('sched-t-pri')) configState.teachers[idx].primarySubjects = e.target.value.split(/[,、]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (e.target.classList.contains('sched-t-sec')) configState.teachers[idx].secondarySubjects = e.target.value.split(/[,、]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (e.target.classList.contains('sched-t-max')) configState.teachers[idx].maxPeriodsPerWeek = Math.max(1, Number(e.target.value) || 22);
        saveConfig();
        renderPreFlight();
      });
    }

    var btnGen = global.document.getElementById('btn-sched-generate');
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
        var applyBtn = global.document.getElementById('btn-sched-apply');
        if (applyBtn) applyBtn.disabled = false;
        setAcademicMascot('cheer', 'เย้! จัดตารางสอนอัตโนมัติได้ ' + lastGenerated.stats.placedCount + ' คาบ ตรวจดูตามห้องแล้วกดนำไปใช้งานได้เลยครับ!');
        if (global.ChaomMascot && !lastGenerated.unplaced.length) global.ChaomMascot.celebrate();
      });
    }

    var roomSel = global.document.getElementById('sched-view-room');
    if (roomSel) roomSel.addEventListener('change', renderGeneratedGrid);

    var btnApply = global.document.getElementById('btn-sched-apply');
    if (btnApply) {
      btnApply.addEventListener('click', function () {
        if (!lastGenerated || !global.AcademicAppBridge) return;
        global.AcademicAppBridge.applyGeneratedTimetable(lastGenerated.entries);
        setAcademicMascot('cheer', 'บันทึกตารางสอนหลักเรียบร้อย! ระบบจัดสอนแทนดึงตารางใหม่นี้ไปใช้ทันทีครับ');
      });
    }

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
