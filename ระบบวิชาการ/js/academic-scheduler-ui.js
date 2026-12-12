/* ============================================================================
   Ban Tha Cha-om Academic Scheduler UI & School-Wide Availability Matrix (v3)
   - Lower Primary (ป.1-ป.3) & Upper Primary (ป.4-ป.6) separate periods + auto hrs/term
   - Term scope per subject (both / term 1 / term 2)
   - Per-teacher Allowed Rooms picker (e.g. ป.1, ป.4, ป.5, ป.6)
   - Per-teacher Kitchen Duty 5x6 tap grid (hard constraint)
   - Dual Preview: Class View <-> Teacher View + High-Res PNG Export (Canvas)
   Strict CSP-safe (no inline handlers).
   ============================================================================ */
(function (global) {
  'use strict';

  var CFG_KEY = 'academicSchedulerConfigV4';
  var CFG_PREV_KEY = 'academicSchedulerConfigV3';
  var GEN_KEY = 'academicSchedulerLastGenV3';
  var SUPABASE_URL = 'https://cgwtgqyllalaogdgyxlo.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNnd3RncXlsbGFsYW9nZGd5eGxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyMDc2MDYsImV4cCI6MjA5NTc4MzYwNn0.hDZPSLM8SVsTDwjpT3-yAhxgBc6b1sX3Tay_HRfyf78';
  var HOMEROOM_OPTS = ['', 'อ.1', 'อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];
  var PRIMARY_ROOMS = ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];
  var SLOT_TIMES = {
    P1: '08.30–09.30',
    P2: '09.30–10.30',
    P3: '10.30–11.30',
    P4: '12.30–13.30',
    P5: '13.30–14.30',
    P6: '14.30–15.30',
    AM: 'ช่วงเช้า',
    PM: 'ช่วงบ่าย'
  };

  var lastGenerated = null;
  var configState = null;
  var staffImportCache = [];
  var pickerContext = null; // { teacherIdx, field }
  var roomPickerIdx = null;
  var dutyPickerIdx = null;
  var cellEditCtx = null; // { room, day, slot }
  var viewMode = 'room'; // 'room' | 'teacher'

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
      { p: ['ภาษาไทย', 'ภาษาอังกฤษ'], s: ['สังคมศึกษา ศาสนา และวัฒนธรรม', 'แนะแนว', 'หน้าที่พลเมือง'] },
      { p: ['วิทยาศาสตร์และเทคโนโลยี', 'สุขศึกษาและพลศึกษา'], s: ['วิทยาการคำนวณ/คอมพิวเตอร์', 'ชุมนุม/ลดเวลาเรียน'] },
      { p: ['ภาษาอังกฤษ', 'สังคมศึกษา ศาสนา และวัฒนธรรม', 'ประวัติศาสตร์'], s: ['ภาษาไทย', 'แนะแนว', 'ภาษาต่างประเทศเพิ่มเติม'] },
      { p: ['กิจกรรมอนุบาล'], s: [] },
      { p: ['ศิลปะ (ทัศนศิลป์/ดนตรี/นาฏศิลป์)', 'การงานอาชีพ'], s: ['ประวัติศาสตร์', 'สุขศึกษาและพลศึกษา', 'ชุมนุม/ลดเวลาเรียน', 'หน้าที่พลเมือง'] }
    ];
    return src.map(function (t, idx) {
      var d = defaultsByIdx[idx % defaultsByIdx.length];
      return {
        email: String(t.id || t.email || ('t' + (idx + 1))),
        name: String(t.name || t.display_name || t.id || 'ครู'),
        homeroom: String(t.homeroom || (idx === 4 ? 'อ.3' : idx === 1 ? 'ป.1' : '')),
        primarySubjects: d.p.slice(),
        secondarySubjects: d.s.slice(),
        allowedRooms: [],
        dutySlots: [],
        maxPeriodsPerWeek: 28
      };
    });
  }

  function cloneDefaultSubjects() {
    return global.AcademicScheduler.DEFAULT_SUBJECTS.map(function (x) { return Object.assign({}, x); });
  }

  function loadConfig() {
    var S = global.AcademicScheduler;
    var fallback = {
      term: '1',
      subjects: cloneDefaultSubjects(),
      rooms: S.DEFAULT_ROOMS.map(function (x) { return Object.assign({}, x); }),
      teachers: defaultTeachersFromBridge(),
      teacherAssignments: {}
    };
    try {
      var raw = global.localStorage.getItem(CFG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.subjects) && Array.isArray(parsed.teachers) && parsed.teachers.length) {
          return {
            term: String(parsed.term || '1'),
            subjects: parsed.subjects,
            rooms: parsed.rooms || fallback.rooms,
            teachers: parsed.teachers.map(function (t) {
              return Object.assign({ allowedRooms: [], dutySlots: [] }, t);
            }),
            teacherAssignments: (parsed.teacherAssignments && typeof parsed.teacherAssignments === 'object') ? parsed.teacherAssignments : {}
          };
        }
      }
      // Seamlessly migrate saved teachers & assignments from V3 while adopting new V4 subjects (fixedSlot + สวดมนต์)
      var prevRaw = global.localStorage.getItem(CFG_PREV_KEY);
      if (prevRaw) {
        var prev = JSON.parse(prevRaw);
        if (prev && Array.isArray(prev.teachers) && prev.teachers.length) {
          return {
            term: String(prev.term || '1'),
            subjects: fallback.subjects,
            rooms: prev.rooms || fallback.rooms,
            teachers: prev.teachers.map(function (t) {
              return Object.assign({ allowedRooms: [], dutySlots: [] }, t);
            }),
            teacherAssignments: (prev.teacherAssignments && typeof prev.teacherAssignments === 'object') ? prev.teacherAssignments : {}
          };
        }
      }
    } catch (e) {}
    return fallback;
  }

  function saveConfig() {
    try { global.localStorage.setItem(CFG_KEY, JSON.stringify(configState)); } catch (e) {}
  }

  function saveLastGenerated() {
    try {
      if (lastGenerated) global.localStorage.setItem(GEN_KEY, JSON.stringify(lastGenerated));
    } catch (e) {}
  }

  function loadLastGenerated() {
    try {
      var raw = global.localStorage.getItem(GEN_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.entries) && parsed.entries.length) return parsed;
      }
    } catch (e) {}
    return null;
  }

  function setAcademicMascot(pose, text) {
    var img = global.document.getElementById('acad-chaom-img');
    var msg = global.document.getElementById('acad-chaom-msg');
    if (img) img.src = '../assets/mascot/chaom-' + (pose || 'book') + '.webp';
    if (msg && text) msg.textContent = text;
  }

  function renderPreFlight() {
    var box = global.document.getElementById('sched-preflight');
    var lowPill = global.document.getElementById('sched-lower-pill');
    var upPill = global.document.getElementById('sched-upper-pill');
    if (!global.AcademicScheduler) return;
    var report = global.AcademicScheduler.analyzeCapacity(configState);
    if (lowPill) {
      var ovL = report.lowerPerRoom > 30;
      lowPill.className = 'chip ' + (ovL ? 'chip-warn' : 'chip-ok');
      lowPill.textContent = 'ป.ต้น: ' + report.lowerPerRoom + '/30 คาบ (' + (report.lowerPerRoom * 20) + ' ชม./เทอม)';
    }
    if (upPill) {
      var ovU = report.upperPerRoom > 30;
      upPill.className = 'chip ' + (ovU ? 'chip-warn' : 'chip-ok');
      upPill.textContent = 'ป.ปลาย: ' + report.upperPerRoom + '/30 คาบ (' + (report.upperPerRoom * 20) + ' ชม./เทอม)';
    }
    if (!box) return;
    var statusHtml = report.ok
      ? '<span class="chip chip-ok">✓ พร้อมจัดตารางสอนอัตโนมัติ</span>'
      : '<span class="chip chip-warn">⚠️ พบจุดที่ควรปรับก่อนจัดตาราง</span>';
    var warnHtml = report.warnings.length
      ? '<ul style="margin:8px 0 0 18px;font-size:13px;color:var(--lg-ink-secondary);">' +
          report.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') +
        '</ul>'
      : '<p style="font-size:13px;color:var(--lg-ink-muted);margin-top:6px;">จำนวนครู ช่วงชั้น และเพดานคาบสอนเพียงพอสำหรับทุกวิชา</p>';
    var needsCapBump = report.totalRequired > report.totalCapacity || (report.overloadedTeachers && report.overloadedTeachers.length > 0);
    var autoCapBtnHtml = needsCapBump
      ? ' <button type="button" class="btn btn-emerald" id="btn-sched-autofit-cap" style="padding:4px 12px;min-height:32px;font-size:12.5px;">⚡ ปรับเพดานครูให้พอดีอัตโนมัติ</button>'
      : '';
    box.innerHTML =
      '<div class="row-flex" style="justify-content:space-between;">' +
        '<strong>Pre-Flight ตรวจความพร้อมก่อนจัดตาราง (ภาคเรียนที่ ' + esc(configState.term || '1') + ')</strong>' +
        '<div class="row-flex">' + autoCapBtnHtml + statusHtml + '</div>' +
      '</div>' +
      '<div style="font-size:13px;color:var(--lg-ink-muted);margin-top:4px;">ป.ต้น <strong>' + report.lowerPerRoom + '/30</strong> · ป.ปลาย <strong>' + report.upperPerRoom + '/30</strong> คาบ · คาบรวมสายประถม <strong>' + report.totalRequired + '</strong> · ความจุครูรวม <strong>' + report.totalCapacity + '</strong> คาบ/สัปดาห์</div>' +
      warnHtml;
    var capBtn = global.document.getElementById('btn-sched-autofit-cap');
    if (capBtn) {
      capBtn.addEventListener('click', function () {
        var primaryTeachers = (configState.teachers || []).filter(function (t) { return !String(t.homeroom || '').trim().startsWith('อ.'); });
        if (!primaryTeachers.length) return;
        var avgNeeded = Math.min(30, Math.ceil(report.totalRequired / primaryTeachers.length) + 1);
        var pinnedMap = report.pinnedLoadByEmail || {};
        primaryTeachers.forEach(function (t) {
          var pinned = pinnedMap[String(t.email || '').trim().toLowerCase()] || 0;
          var target = Math.min(30, Math.max(Number(t.maxPeriodsPerWeek) || 28, avgNeeded, pinned));
          t.maxPeriodsPerWeek = target;
        });
        saveConfig();
        renderTeachersTable();
        renderPreFlight();
      });
    }
  }

  function buildFixedSlotOptions(selectedVal) {
    var S = global.AcademicScheduler;
    var val = String(selectedVal || '').trim();
    var opts = ['<option value=""' + (!val ? ' selected' : '') + '>อัตโนมัติ</option>'];
    var quick = [
      { v: '4|P6', l: '📌 พฤหัสฯ คาบ 6 (ลูกเสือ)' },
      { v: '4|P1', l: '📌 พฤหัสฯ คาบ 1 (ลูกเสือ)' },
      { v: '5|P6', l: '📌 ศุกร์ คาบ 6 (เข้าสี/สวดมนต์)' },
      { v: '3|P6', l: '📌 พุธ คาบ 6' }
    ];
    var seen = {};
    quick.forEach(function (q) {
      seen[q.v] = true;
      opts.push('<option value="' + q.v + '"' + (val === q.v ? ' selected' : '') + '>' + q.l + '</option>');
    });
    S.DAYS.forEach(function (d) {
      S.PRIMARY_SLOTS.forEach(function (sl, i) {
        var v = d + '|' + sl;
        if (seen[v]) return;
        opts.push('<option value="' + v + '"' + (val === v ? ' selected' : '') + '>' + S.DAY_NAMES[d] + ' คาบ ' + (i + 1) + '</option>');
      });
    });
    return opts.join('');
  }

  function renderSubjectsTable() {
    var tbody = global.document.getElementById('sched-subjects-tbody');
    if (!tbody) return;
    var curTerm = String(configState.term || '1');
    tbody.innerHTML = configState.subjects.map(function (s, idx) {
      var on = s.enabled !== false;
      var scope = String(s.termScope || 'both');
      var activeThisTerm = on && (scope === 'both' || scope === curTerm);
      var lp = s.lowerPeriods != null ? Number(s.lowerPeriods) : Number(s.periodsPerWeek || 0);
      var up = s.upperPeriods != null ? Number(s.upperPeriods) : Number(s.periodsPerWeek || 0);
      var fixedVal = String(s.fixedSlot || '').trim();
      return '<tr style="' + (activeThisTerm ? '' : 'opacity:0.52;') + '">' +
        '<td style="text-align:center;"><input type="checkbox" class="sched-subj-en" data-idx="' + idx + '"' + (on ? ' checked' : '') + ' aria-label="เปิดใช้วิชา ' + esc(s.name) + '"></td>' +
        '<td><strong>' + esc(s.name) + '</strong>' +
          '<div style="font-size:11.5px;color:var(--lg-ink-muted);">' +
            (s.group ? esc(s.group) + ' · ' : '') +
            'ป.ต้น ' + (lp * 20) + ' ชม./เทอม · ป.ปลาย ' + (up * 20) + ' ชม./เทอม' +
          '</div></td>' +
        '<td><input type="number" class="inp sched-subj-lp" data-idx="' + idx + '" min="0" max="10" value="' + lp + '" style="width:58px;padding:6px 5px;"' + (on ? '' : ' disabled') + ' aria-label="คาบ ป.ต้น"></td>' +
        '<td><input type="number" class="inp sched-subj-up" data-idx="' + idx + '" min="0" max="10" value="' + up + '" style="width:58px;padding:6px 5px;"' + (on ? '' : ' disabled') + ' aria-label="คาบ ป.ปลาย"></td>' +
        '<td><select class="sel sched-subj-term" data-idx="' + idx + '" style="padding:6px 6px;font-size:12.5px;"' + (on ? '' : ' disabled') + '>' +
          '<option value="both"' + (scope === 'both' ? ' selected' : '') + '>ทั้ง 2 เทอม</option>' +
          '<option value="1"' + (scope === '1' ? ' selected' : '') + '>เฉพาะเทอม 1</option>' +
          '<option value="2"' + (scope === '2' ? ' selected' : '') + '>เฉพาะเทอม 2</option>' +
        '</select></td>' +
        '<td><select class="sel sched-subj-fixed' + (fixedVal ? ' sched-assign-pinned' : '') + '" data-idx="' + idx + '" style="padding:6px 6px;font-size:12.5px;max-width:155px;"' + (on ? '' : ' disabled') + ' aria-label="ล็อกวันและคาบ">' +
          buildFixedSlotOptions(fixedVal) +
        '</select></td>' +
        '<td><select class="sel sched-subj-w" data-idx="' + idx + '" style="padding:6px 6px;font-size:12.5px;"' + (on ? '' : ' disabled') + '>' +
          '<option value="morning"' + (s.preferWindow === 'morning' ? ' selected' : '') + '>เช้า (1–3)</option>' +
          '<option value="afternoon"' + (s.preferWindow === 'afternoon' ? ' selected' : '') + '>บ่าย (4–6)</option>' +
          '<option value="any"' + (s.preferWindow === 'any' ? ' selected' : '') + '>ช่วงไหนก็ได้</option>' +
        '</select></td>' +
        '<td style="text-align:center;"><input type="checkbox" class="sched-subj-c" data-idx="' + idx + '"' + (s.allowCombined ? ' checked' : '') + (on ? '' : ' disabled') + ' aria-label="สอนควบหลายห้องได้"></td>' +
        '<td style="text-align:center;"><button type="button" class="btn sched-subj-del" data-idx="' + idx + '" aria-label="ลบวิชา" style="padding:4px 8px;min-height:32px;font-size:12px;">✕</button></td>' +
      '</tr>';
    }).join('');
    renderAssignmentMatrix();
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

  function renderAllowedRoomsCell(t, idx) {
    var rooms = Array.isArray(t.allowedRooms) ? t.allowedRooms : [];
    var label = rooms.length ? rooms.join(', ') : 'ทุกชั้น (ป.1–ป.6)';
    return '<div class="sched-pill-wrap" style="min-width:110px;">' +
      '<span class="sched-pill' + (rooms.length ? ' sched-pill-pri' : '') + '">' + esc(label) + '</span>' +
      '<button type="button" class="btn sched-pick-rooms" data-idx="' + idx + '" style="padding:3px 9px;min-height:30px;font-size:12px;">ตั้งชั้น</button>' +
    '</div>';
  }

  function renderDutyCell(t, idx) {
    var slots = Array.isArray(t.dutySlots) ? t.dutySlots : [];
    return '<div class="sched-pill-wrap" style="min-width:96px;">' +
      (slots.length ? ('<span class="sched-pill sched-pill-duty">🍲 ' + slots.length + ' คาบ</span>') : '<span style="font-size:12px;color:var(--lg-ink-muted);">ไม่มี</span>') +
      '<button type="button" class="btn sched-pick-duty" data-idx="' + idx + '" style="padding:3px 9px;min-height:30px;font-size:12px;">🍲 ตั้งเวร</button>' +
    '</div>';
  }

  function renderTeachersTable() {
    var tbody = global.document.getElementById('sched-teachers-tbody');
    if (!tbody) return;
    if (!configState.teachers.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--lg-ink-muted);padding:16px;">ยังไม่มีรายชื่อครู — กด "📥 ดึงรายชื่อครูจากทำเนียบบุคลากร" หรือ "+ เพิ่มครู"</td></tr>';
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
        '<td><select class="sel sched-t-hr" data-idx="' + idx + '" style="min-width:80px;padding:6px 6px;">' + hrOpts + '</select></td>' +
        '<td>' + renderAllowedRoomsCell(t, idx) + '</td>' +
        '<td>' + renderChipsCell(t.primarySubjects, idx, 'primarySubjects') + '</td>' +
        '<td>' + renderChipsCell(t.secondarySubjects, idx, 'secondarySubjects') + '</td>' +
        '<td>' + renderDutyCell(t, idx) + '</td>' +
        '<td><input type="number" class="inp sched-t-max" data-idx="' + idx + '" min="4" max="30" value="' + Number(t.maxPeriodsPerWeek || 24) + '" style="width:62px;padding:6px 6px;"></td>' +
        '<td style="text-align:center;"><button type="button" class="btn sched-t-del" data-idx="' + idx + '" aria-label="ลบครู" style="padding:4px 8px;min-height:32px;font-size:12px;">✕</button></td>' +
      '</tr>';
    }).join('');
    syncTeacherViewSelect();
    renderAssignmentMatrix();
  }

  function renderAssignmentMatrix() {
    var tbody = global.document.getElementById('sched-assign-tbody');
    var loadBox = global.document.getElementById('sched-assign-loads');
    if (!tbody || !global.AcademicScheduler || !configState) return;
    var S = global.AcademicScheduler;
    var term = String(configState.term || '1');
    var activeSubjs = S.getActiveSubjects(configState.subjects, term);
    var primaryTeachers = (configState.teachers || []).filter(function (t) {
      return !String(t.homeroom || '').trim().startsWith('อ.');
    });
    var assigns = configState.teacherAssignments || {};

    if (!activeSubjs.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--lg-ink-muted);padding:14px;">ยังไม่มีรายวิชาที่เปิดใช้ในภาคเรียนนี้</td></tr>';
      if (loadBox) loadBox.innerHTML = '';
      return;
    }

    var optsBase = '<option value="">(อัตโนมัติ)</option>' + primaryTeachers.map(function (t) {
      return '<option value="' + esc(t.email) + '">' + esc(t.name) + '</option>';
    }).join('');

    tbody.innerHTML = activeSubjs.map(function (subj) {
      var cells = PRIMARY_ROOMS.map(function (rm) {
        var cnt = S.periodsForRoom(subj, rm, term);
        if (!cnt) return '<td style="text-align:center;color:var(--lg-ink-faint);">—</td>';
        var key = subj.name + '|' + rm;
        var val = assigns[key] || '';
        if (val && !primaryTeachers.some(function (t) { return t.email === val; })) val = '';
        return '<td style="padding:4px;"><select class="sel sched-assign-sel' + (val ? ' sched-assign-pinned' : '') + '" data-key="' + esc(key) + '" aria-label="' + esc(subj.name + ' ' + rm) + '" style="width:100%;min-width:96px;padding:5px 6px;font-size:12.5px;min-height:34px;">' +
          optsBase.replace('value="' + esc(val) + '"', 'value="' + esc(val) + '" selected') +
        '</select></td>';
      }).join('');
      return '<tr><td><strong>' + esc(subj.name) + '</strong></td>' + cells + '</tr>';
    }).join('');

    if (loadBox) {
      var report = S.analyzeCapacity(configState);
      var loads = report.pinnedLoadByEmail || {};
      loadBox.innerHTML = primaryTeachers.map(function (t) {
        var pinned = loads[String(t.email || '').trim().toLowerCase()] || 0;
        var cap = Math.max(1, Number(t.maxPeriodsPerWeek) || 24);
        var cls = pinned > cap ? 'chip-warn' : (pinned > 0 ? 'chip-ok' : '');
        return '<span class="chip ' + cls + '" style="font-size:12px;">' + esc(t.name) + ': ล็อก ' + pinned + '/' + cap + ' คาบ</span>';
      }).join('');
    }
  }

  // ---- Modals: Subject Picker, Allowed Rooms Picker, Kitchen Duty 5x6 Picker ----
  function openSubjectPicker(teacherIdx, field) {
    var modal = global.document.getElementById('sched-subj-picker-modal');
    var titleEl = global.document.getElementById('sched-picker-title');
    var listEl = global.document.getElementById('sched-picker-list');
    var t = configState.teachers[teacherIdx];
    if (!modal || !listEl || !t) return;
    pickerContext = { teacherIdx: teacherIdx, field: field };
    if (titleEl) titleEl.textContent = (field === 'primarySubjects' ? 'เลือกวิชาเอก' : 'เลือกวิชาสอนเสริม') + ' — ' + t.name;

    var current = new Set(Array.isArray(t[field]) ? t[field] : []);
    var allChoices = configState.subjects.filter(function (s) { return s && s.enabled !== false; }).map(function (s) { return s.name; });
    if (allChoices.indexOf('กิจกรรมอนุบาล') === -1) allChoices.push('กิจกรรมอนุบาล');
    current.forEach(function (name) { if (allChoices.indexOf(name) === -1) allChoices.push(name); });

    listEl.innerHTML = allChoices.map(function (name) {
      var active = current.has(name);
      return '<label class="sched-choice-chip' + (active ? ' active' : '') + '">' +
        '<input type="checkbox" class="sched-choice-chk" value="' + esc(name) + '"' + (active ? ' checked' : '') + '>' +
        '<span>' + esc(name) + '</span></label>';
    }).join('');
    listEl.querySelectorAll('.sched-choice-chk').forEach(function (chk) {
      chk.addEventListener('change', function () { chk.parentElement.classList.toggle('active', chk.checked); });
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
    listEl.querySelectorAll('.sched-choice-chk:checked').forEach(function (chk) { picked.push(chk.value); });
    t[pickerContext.field] = picked;
    saveConfig();
    renderTeachersTable();
    renderPreFlight();
    closeSubjectPicker();
  }

  function openRoomsPicker(teacherIdx) {
    var modal = global.document.getElementById('sched-rooms-modal');
    var titleEl = global.document.getElementById('sched-rooms-title');
    var listEl = global.document.getElementById('sched-rooms-list');
    var t = configState.teachers[teacherIdx];
    if (!modal || !listEl || !t) return;
    roomPickerIdx = teacherIdx;
    if (titleEl) titleEl.textContent = 'ชั้นที่สอนได้ — ' + t.name;

    var cur = new Set(Array.isArray(t.allowedRooms) && t.allowedRooms.length ? t.allowedRooms : PRIMARY_ROOMS);
    listEl.innerHTML = PRIMARY_ROOMS.map(function (rm) {
      var active = cur.has(rm);
      return '<label class="sched-choice-chip' + (active ? ' active' : '') + '">' +
        '<input type="checkbox" class="sched-room-chk" value="' + esc(rm) + '"' + (active ? ' checked' : '') + '>' +
        '<span>' + esc(rm) + '</span></label>';
    }).join('');
    listEl.querySelectorAll('.sched-room-chk').forEach(function (chk) {
      chk.addEventListener('change', function () { chk.parentElement.classList.toggle('active', chk.checked); });
    });
    modal.hidden = false;
  }

  function closeRoomsPicker() {
    var modal = global.document.getElementById('sched-rooms-modal');
    if (modal) modal.hidden = true;
    roomPickerIdx = null;
  }

  function setRoomsQuick(targetList) {
    var listEl = global.document.getElementById('sched-rooms-list');
    if (!listEl) return;
    var set = new Set(targetList);
    listEl.querySelectorAll('.sched-room-chk').forEach(function (chk) {
      chk.checked = set.has(chk.value);
      chk.parentElement.classList.toggle('active', chk.checked);
    });
  }

  function saveRoomsPicker() {
    if (roomPickerIdx == null) return;
    var listEl = global.document.getElementById('sched-rooms-list');
    var t = configState.teachers[roomPickerIdx];
    if (!listEl || !t) return;
    var picked = [];
    listEl.querySelectorAll('.sched-room-chk:checked').forEach(function (chk) { picked.push(chk.value); });
    // Store [] when all 6 primary rooms selected (means "all")
    t.allowedRooms = picked.length === PRIMARY_ROOMS.length ? [] : picked;
    saveConfig();
    renderTeachersTable();
    renderPreFlight();
    closeRoomsPicker();
  }

  function openDutyPicker(teacherIdx) {
    var modal = global.document.getElementById('sched-duty-modal');
    var titleEl = global.document.getElementById('sched-duty-title');
    var gridEl = global.document.getElementById('sched-duty-grid');
    var t = configState.teachers[teacherIdx];
    var S = global.AcademicScheduler;
    if (!modal || !gridEl || !t || !S) return;
    dutyPickerIdx = teacherIdx;
    if (titleEl) titleEl.textContent = '🍲 เวรอาหารกลางวัน / ช่วงไม่ว่าง — ' + t.name;

    var cur = new Set(Array.isArray(t.dutySlots) ? t.dutySlots : []);
    var head = S.PRIMARY_SLOTS.map(function (s, i) { return '<th>ค.' + (i + 1) + '</th>'; }).join('');
    var rows = S.DAYS.map(function (day) {
      var cells = S.PRIMARY_SLOTS.map(function (slot) {
        var key = day + '|' + slot;
        var on = cur.has(key);
        return '<td style="padding:4px;"><button type="button" class="btn sched-duty-cell' + (on ? ' active' : '') + '" data-key="' + key + '" style="width:100%;min-height:36px;padding:4px 6px;font-size:12px;">' + (on ? '🍲 เวร' : 'ว่าง') + '</button></td>';
      }).join('');
      return '<tr><th style="text-align:left;padding:4px 8px;">' + esc(S.DAY_NAMES[day]) + '</th>' + cells + '</tr>';
    }).join('');
    gridEl.innerHTML = '<table><thead><tr><th>วัน</th>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>';
    gridEl.querySelectorAll('.sched-duty-cell').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var active = btn.classList.toggle('active');
        btn.textContent = active ? '🍲 เวร' : 'ว่าง';
      });
    });
    modal.hidden = false;
  }

  function closeDutyPicker() {
    var modal = global.document.getElementById('sched-duty-modal');
    if (modal) modal.hidden = true;
    dutyPickerIdx = null;
  }

  function saveDutyPicker() {
    if (dutyPickerIdx == null) return;
    var gridEl = global.document.getElementById('sched-duty-grid');
    var t = configState.teachers[dutyPickerIdx];
    if (!gridEl || !t) return;
    var picked = [];
    gridEl.querySelectorAll('.sched-duty-cell.active').forEach(function (btn) {
      picked.push(btn.getAttribute('data-key'));
    });
    t.dutySlots = picked;
    saveConfig();
    renderTeachersTable();
    renderPreFlight();
    if (lastGenerated) renderGeneratedGrid();
    closeDutyPicker();
  }

  // ---- Staff Directory Import ----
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
        SUPABASE_URL + '/rest/v1/staff_directory?select=id,full_name,position,subject_group,homeroom_class&order=display_order.asc,full_name.asc',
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
        allowedRooms: [],
        dutySlots: [],
        maxPeriodsPerWeek: 24
      });
    });
    if (!picked.length) return;
    if (replaceExisting) {
      configState.teachers = picked;
    } else {
      var byName = {};
      configState.teachers.forEach(function (t) { byName[String(t.name || '').trim()] = t; });
      picked.forEach(function (t) { if (!byName[t.name]) configState.teachers.push(t); });
    }
    saveConfig();
    renderTeachersTable();
    renderPreFlight();
    closeStaffImportModal();
    setAcademicMascot('cheer', 'นำเข้ารายชื่อครูจากทำเนียบบุคลากรแล้ว ' + picked.length + ' ท่าน! ตั้งชั้นที่สอนและเวรอาหารได้เลยครับ');
  }

  // ---- Dual Preview (Room View <-> Teacher View) & High-Res PNG Export ----
  function teacherNameMap() {
    var map = {};
    (configState.teachers || []).forEach(function (t) { map[t.email] = t.name; });
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    if (snap && snap.teachers) {
      snap.teachers.forEach(function (t) { map[t.id] = t.name || t.display_name || t.id; });
    }
    return map;
  }

  function syncTeacherViewSelect() {
    var sel = global.document.getElementById('sched-view-teacher');
    if (!sel || !configState) return;
    var prev = sel.value;
    sel.innerHTML = (configState.teachers || []).map(function (t) {
      return '<option value="' + esc(t.email) + '">' + esc(t.name) + (t.homeroom ? (' (' + esc(t.homeroom) + ')') : '') + '</option>';
    }).join('');
    if (prev && (configState.teachers || []).some(function (t) { return t.email === prev; })) sel.value = prev;
  }

  function buildCurrentViewData() {
    if (!lastGenerated) return null;
    var S = global.AcademicScheduler;
    var tMap = teacherNameMap();
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    var yr = (snap && snap.academicYear) || '2569';
    var term = String(configState.term || '1');

    if (viewMode === 'teacher') {
      var tSel = global.document.getElementById('sched-view-teacher');
      var tEmail = (tSel && tSel.value) || (configState.teachers[0] && configState.teachers[0].email) || '';
      var tObj = (configState.teachers || []).find(function (t) { return t.email === tEmail; });
      var tName = (tObj && tObj.name) || tMap[tEmail] || 'ครูผู้สอน';
      var isKg = Boolean(tObj && String(tObj.homeroom || '').startsWith('อ.'));
      var slots = isKg ? S.KG_SLOTS : S.PRIMARY_SLOTS;
      var dutySet = new Set((tObj && tObj.dutySlots) || []);
      var grid = {};
      var teachCount = 0;
      lastGenerated.entries.forEach(function (e) {
        if (e.teacher_email === tEmail) {
          var k = e.day_of_week + '|' + e.slot_code;
          if (!grid[k]) {
            grid[k] = { title: e.subject_name, sub: e.classroom, kind: 'teach' };
            teachCount++;
          } else {
            grid[k].sub += ', ' + e.classroom;
          }
        }
      });
      dutySet.forEach(function (dk) {
        if (!grid[dk]) grid[dk] = { title: '🍲 เวรอาหารกลางวัน', sub: 'งดจัดสอน', kind: 'duty' };
      });
      return {
        mode: 'teacher',
        title: 'ตารางสอน ' + tName + (tObj && tObj.homeroom ? (' (ประจำชั้น ' + tObj.homeroom + ')') : ''),
        subtitle: 'โรงเรียนบ้านท่าชะอม · ภาคเรียนที่ ' + term + ' ปีการศึกษา ' + yr,
        footer: 'รวมสอน ' + teachCount + ' คาบ/สัปดาห์ · เวรอาหารกลางวัน ' + dutySet.size + ' คาบ',
        fileSlug: 'teacher-' + tName.replace(/\s+/g, '_'),
        slots: slots,
        grid: grid
      };
    }

    var roomSel = global.document.getElementById('sched-view-room');
    var room = (roomSel && roomSel.value) || 'ป.4';
    var isKgRoom = room.startsWith('อ.');
    var slotsR = isKgRoom ? S.KG_SLOTS : S.PRIMARY_SLOTS;
    var gridR = {};
    var countR = 0;
    lastGenerated.entries.forEach(function (e) {
      if (e.classroom === room) {
        gridR[e.day_of_week + '|' + e.slot_code] = {
          title: e.subject_name,
          sub: tMap[e.teacher_email] || e.teacher_email,
          kind: 'teach'
        };
        countR++;
      }
    });
    return {
      mode: 'room',
      title: 'ตารางเรียน ชั้น ' + room,
      subtitle: 'โรงเรียนบ้านท่าชะอม · ภาคเรียนที่ ' + term + ' ปีการศึกษา ' + yr,
      footer: 'รวมทั้งหมด ' + countR + ' คาบ/สัปดาห์',
      fileSlug: 'class-' + room,
      slots: slotsR,
      grid: gridR
    };
  }

  function renderGeneratedGrid() {
    var wrap = global.document.getElementById('sched-grid-area');
    var pngBtn = global.document.getElementById('btn-sched-export-png');
    if (!wrap || !lastGenerated) return;
    var S = global.AcademicScheduler;
    var view = buildCurrentViewData();
    if (!view) return;
    if (pngBtn) pngBtn.disabled = false;

    var headCells = view.slots.map(function (s, i) {
      var lbl = s.startsWith('P') ? ('คาบ ' + (i + 1)) : s;
      return '<th>' + esc(lbl) + '<div style="font-size:10.5px;font-weight:500;color:var(--lg-ink-muted);">' + esc(SLOT_TIMES[s] || '') + '</div></th>';
    }).join('');

    var rows = S.DAYS.map(function (day) {
      var cells = view.slots.map(function (slot) {
        var c = view.grid[day + '|' + slot];
        var editable = view.mode === 'room';
        var editAttrs = editable ? (' data-edit-day="' + day + '" data-edit-slot="' + esc(slot) + '" title="แตะเพื่อแก้ไขคาบนี้"') : '';
        var editCls = editable ? ' sched-cell-editable' : '';
        if (!c) return '<td class="' + editCls.trim() + '" style="color:var(--lg-ink-faint);text-align:center;"' + editAttrs + '>— ว่าง —</td>';
        var cls = (c.kind === 'duty' ? 'mtx-duty' : 'sched-cell-filled') + editCls;
        return '<td class="' + cls + '"' + editAttrs + '><strong>' + esc(c.title) + '</strong><div style="font-size:12px;color:var(--lg-ink-muted);">' + esc(c.sub) + '</div></td>';
      }).join('');
      return '<tr><th>' + esc(S.DAY_NAMES[day]) + '</th>' + cells + '</tr>';
    }).join('');

    var st = lastGenerated.stats || { placedCount: lastGenerated.entries.length, totalRequested: lastGenerated.entries.length, primaryMatches: 0 };
    var unplacedLen = Array.isArray(lastGenerated.unplaced) ? lastGenerated.unplaced.length : 0;
    var unplacedHtml = unplacedLen
      ? '<div style="margin-top:12px;padding:10px 12px;border-radius:12px;background:var(--lg-amber-soft);border:1px solid rgba(217,119,6,.3);font-size:12.5px;">' +
          '<strong style="color:var(--lg-amber);">🔍 รายละเอียดคาบที่ยังจัดไม่ลง (' + unplacedLen + ' คาบ):</strong>' +
          '<ul style="margin:6px 0 0 18px;color:var(--lg-ink);">' +
          lastGenerated.unplaced.slice(0, 12).map(function (u) {
            return '<li><strong>' + esc(u.classroom) + ' · ' + esc(u.subject) + '</strong> — ' + esc(u.reason) + '</li>';
          }).join('') +
          (unplacedLen > 12 ? '<li>...และอีก ' + (unplacedLen - 12) + ' คาบ</li>' : '') +
          '</ul></div>'
      : '';
    wrap.innerHTML =
      '<div class="row-flex" style="margin-bottom:10px;justify-content:space-between;">' +
        '<div style="font-size:13.5px;"><strong>' + esc(view.title) + '</strong> · ' + esc(view.footer) +
          (view.mode === 'room' ? ' <span style="color:var(--lg-ink-muted);">(แตะช่องใดก็ได้เพื่อแก้คาบ)</span>' : '') + '</div>' +
        (unplacedLen
          ? '<span class="chip chip-warn">ยังจัดไม่ลง ' + unplacedLen + ' คาบ</span>'
          : '<span class="chip chip-ok">✓ ครบทุกคาบไม่มีชน</span>') +
      '</div>' +
      '<div class="table-scroll"><table><thead><tr><th>วัน / คาบ</th>' + headCells + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      unplacedHtml;

    if (view.mode === 'room') {
      var curRoom = (global.document.getElementById('sched-view-room') || {}).value || 'ป.4';
      wrap.querySelectorAll('.sched-cell-editable').forEach(function (td) {
        td.addEventListener('click', function () {
          openCellEditor(curRoom, Number(td.getAttribute('data-edit-day')), td.getAttribute('data-edit-slot'));
        });
      });
    }
  }

  function openCellEditor(room, day, slot) {
    var doc = global.document;
    var modal = doc.getElementById('sched-cell-modal');
    var titleEl = doc.getElementById('sched-cell-title');
    var subjSel = doc.getElementById('sched-cell-subj');
    var teachSel = doc.getElementById('sched-cell-teacher');
    if (!modal || !subjSel || !teachSel || !lastGenerated) return;

    var S = global.AcademicScheduler;
    cellEditCtx = { room: room, day: day, slot: slot };
    if (titleEl) {
      titleEl.textContent = 'แก้ไขคาบเรียน — ' + room + ' · วัน' + (S.DAY_NAMES[day] || day) + ' ' + (slot.startsWith('P') ? ('คาบ ' + slot.slice(1)) : slot);
    }

    var existing = lastGenerated.entries.find(function (e) {
      return e.classroom === room && Number(e.day_of_week) === day && e.slot_code === slot;
    });

    var subjNames = (configState.subjects || []).map(function (s) { return s.name; });
    if (existing && existing.subject_name && subjNames.indexOf(existing.subject_name) === -1) subjNames.unshift(existing.subject_name);
    subjSel.innerHTML = subjNames.map(function (n) {
      return '<option value="' + esc(n) + '"' + (existing && existing.subject_name === n ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');

    teachSel.innerHTML = (configState.teachers || []).map(function (t) {
      return '<option value="' + esc(t.email) + '"' + (existing && existing.teacher_email === t.email ? ' selected' : '') + '>' + esc(t.name) + '</option>';
    }).join('');

    modal.hidden = false;
  }

  function closeCellEditor() {
    var modal = global.document.getElementById('sched-cell-modal');
    if (modal) modal.hidden = true;
    cellEditCtx = null;
  }

  function saveCellEditor(clearSlot) {
    if (!cellEditCtx || !lastGenerated) return;
    var doc = global.document;
    var room = cellEditCtx.room, day = cellEditCtx.day, slot = cellEditCtx.slot;
    lastGenerated.entries = lastGenerated.entries.filter(function (e) {
      return !(e.classroom === room && Number(e.day_of_week) === day && e.slot_code === slot);
    });
    if (!clearSlot) {
      var subj = (doc.getElementById('sched-cell-subj') || {}).value || '';
      var tEmail = (doc.getElementById('sched-cell-teacher') || {}).value || '';
      if (subj && tEmail) {
        var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
        lastGenerated.entries.push({
          academic_year: (snap && snap.academicYear) || '2569',
          term: String(configState.term || '1'),
          level: room.startsWith('อ.') ? 'kindergarten' : 'primary',
          day_of_week: day,
          slot_code: slot,
          classroom: room,
          subject_name: subj,
          teacher_email: tEmail
        });
      }
    }
    saveLastGenerated();
    renderGeneratedGrid();
    closeCellEditor();
  }

  function wrapCanvasText(ctx, text, maxW, maxLines) {
    var words = String(text || '').split(/\s+/);
    var lines = [];
    var cur = '';
    words.forEach(function (w) {
      var test = cur ? (cur + ' ' + w) : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 2 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }

  function exportTimetablePng() {
    var view = buildCurrentViewData();
    var S = global.AcademicScheduler;
    if (!view || !S || typeof global.document === 'undefined') return;

    var W = 1600, H = 960;
    var canvas = global.document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    // Warm cream background
    ctx.fillStyle = '#F6F3EA';
    ctx.fillRect(0, 0, W, H);

    // Header banner
    ctx.fillStyle = '#2F4A2A';
    ctx.fillRect(0, 0, W, 128);
    ctx.fillStyle = '#FFFDF7';
    ctx.font = '700 34px Sarabun, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(view.title, 48, 62);
    ctx.fillStyle = '#D9E8CE';
    ctx.font = '500 22px Sarabun, sans-serif';
    ctx.fillText(view.subtitle, 48, 102);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFDF7';
    ctx.font = '600 22px Sarabun, sans-serif';
    ctx.fillText(view.footer, W - 48, 84);

    // Table geometry
    var padX = 40, topY = 156, tableW = W - padX * 2, tableH = H - topY - 48;
    var dayColW = 150;
    var slotCols = view.slots.length;
    var slotW = (tableW - dayColW) / slotCols;
    var headH = 74;
    var rowH = (tableH - headH) / S.DAYS.length;

    // Header row
    ctx.fillStyle = '#E6EFE0';
    ctx.fillRect(padX, topY, tableW, headH);
    ctx.strokeStyle = '#B7C6AE';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX, topY, tableW, tableH);

    ctx.fillStyle = '#24301F';
    ctx.textAlign = 'center';
    ctx.font = '700 22px Sarabun, sans-serif';
    ctx.fillText('วัน / คาบ', padX + dayColW / 2, topY + 46);

    view.slots.forEach(function (s, idx) {
      var x = padX + dayColW + idx * slotW;
      ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x, topY + tableH); ctx.stroke();
      ctx.fillStyle = '#24301F';
      ctx.font = '700 22px Sarabun, sans-serif';
      ctx.fillText(s.startsWith('P') ? ('คาบ ' + (idx + 1)) : s, x + slotW / 2, topY + 32);
      ctx.fillStyle = '#586651';
      ctx.font = '500 17px Sarabun, sans-serif';
      ctx.fillText(SLOT_TIMES[s] || '', x + slotW / 2, topY + 58);
    });

    // Day rows
    S.DAYS.forEach(function (day, rIdx) {
      var y = topY + headH + rIdx * rowH;
      ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(padX + tableW, y); ctx.stroke();

      ctx.fillStyle = '#F0EDE2';
      ctx.fillRect(padX + 1, y + 1, dayColW - 2, rowH - 2);
      ctx.fillStyle = '#24301F';
      ctx.font = '700 24px Sarabun, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(S.DAY_NAMES[day], padX + dayColW / 2, y + rowH / 2 + 8);

      view.slots.forEach(function (slot, cIdx) {
        var x = padX + dayColW + cIdx * slotW;
        var cell = view.grid[day + '|' + slot];
        if (!cell) {
          ctx.fillStyle = '#FFFDF7';
          ctx.fillRect(x + 1, y + 1, slotW - 2, rowH - 2);
          ctx.fillStyle = '#A8B3A2';
          ctx.font = '500 18px Sarabun, sans-serif';
          ctx.fillText('— ว่าง —', x + slotW / 2, y + rowH / 2 + 6);
          return;
        }
        ctx.fillStyle = cell.kind === 'duty' ? '#FEF3C7' : '#ECF6E6';
        ctx.fillRect(x + 1, y + 1, slotW - 2, rowH - 2);

        ctx.fillStyle = cell.kind === 'duty' ? '#92400E' : '#1E331A';
        ctx.font = '700 20px Sarabun, sans-serif';
        var lines = wrapCanvasText(ctx, cell.title, slotW - 18, 2);
        var startY = y + (lines.length === 1 ? 48 : 38);
        lines.forEach(function (ln, li) {
          ctx.fillText(ln, x + slotW / 2, startY + li * 26);
        });

        ctx.fillStyle = cell.kind === 'duty' ? '#B45309' : '#4E6147';
        ctx.font = '500 17px Sarabun, sans-serif';
        var subLines = wrapCanvasText(ctx, cell.sub, slotW - 18, 1);
        ctx.fillText(subLines[0] || '', x + slotW / 2, y + rowH - 24);
      });
    });

    var url = canvas.toDataURL('image/png');
    var a = global.document.createElement('a');
    a.href = url;
    a.download = 'timetable-' + view.fileSlug + '.png';
    global.document.body.appendChild(a);
    a.click();
    a.remove();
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

    var termSel = doc.getElementById('sched-term-sel');
    if (termSel) {
      termSel.value = String(configState.term || '1');
      termSel.addEventListener('change', function () {
        configState.term = termSel.value;
        saveConfig();
        renderSubjectsTable();
        renderPreFlight();
      });
    }

    renderSubjectsTable();
    renderTeachersTable();
    renderPreFlight();
    renderAvailabilityMatrix();

    var restored = loadLastGenerated();
    if (restored) {
      lastGenerated = restored;
      renderGeneratedGrid();
      var applyInitBtn = doc.getElementById('btn-sched-apply');
      if (applyInitBtn) applyInitBtn.disabled = false;
    }

    var subjTbody = doc.getElementById('sched-subjects-tbody');
    if (subjTbody) {
      subjTbody.addEventListener('change', function (e) {
        var idx = Number(e.target.getAttribute('data-idx'));
        if (!Number.isInteger(idx) || !configState.subjects[idx]) return;
        var s = configState.subjects[idx];
        if (e.target.classList.contains('sched-subj-en')) {
          s.enabled = !!e.target.checked;
          renderSubjectsTable();
        }
        if (e.target.classList.contains('sched-subj-lp')) {
          s.lowerPeriods = Math.max(0, Number(e.target.value) || 0);
          s.periodsPerWeek = s.lowerPeriods;
          renderSubjectsTable();
        }
        if (e.target.classList.contains('sched-subj-up')) {
          s.upperPeriods = Math.max(0, Number(e.target.value) || 0);
          renderSubjectsTable();
        }
        if (e.target.classList.contains('sched-subj-term')) {
          s.termScope = e.target.value;
          renderSubjectsTable();
        }
        if (e.target.classList.contains('sched-subj-fixed')) {
          s.fixedSlot = e.target.value;
          renderSubjectsTable();
        }
        if (e.target.classList.contains('sched-subj-w')) s.preferWindow = e.target.value;
        if (e.target.classList.contains('sched-subj-c')) s.allowCombined = !!e.target.checked;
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
        var lpEl = doc.getElementById('sched-new-subj-lp');
        var upEl = doc.getElementById('sched-new-subj-up');
        var winEl = doc.getElementById('sched-new-subj-window');
        var name = nameEl ? nameEl.value.trim() : '';
        if (!name) return;
        var lp = Math.max(0, Math.min(10, Number(lpEl && lpEl.value) || 1));
        var up = Math.max(0, Math.min(10, Number(upEl && upEl.value) || 1));
        var exists = configState.subjects.some(function (s) { return String(s.name || '').trim() === name; });
        if (exists) {
          configState.subjects.forEach(function (s) { if (String(s.name || '').trim() === name) s.enabled = true; });
        } else {
          configState.subjects.push({
            name: name,
            group: 'รายวิชาเพิ่มเติม',
            lowerPeriods: lp,
            upperPeriods: up,
            periodsPerWeek: lp,
            termScope: 'both',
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
        if (pickBtn) { openSubjectPicker(Number(pickBtn.getAttribute('data-idx')), pickBtn.getAttribute('data-field')); return; }
        var roomBtn = e.target.closest('.sched-pick-rooms');
        if (roomBtn) { openRoomsPicker(Number(roomBtn.getAttribute('data-idx'))); return; }
        var dutyBtn = e.target.closest('.sched-pick-duty');
        if (dutyBtn) { openDutyPicker(Number(dutyBtn.getAttribute('data-idx'))); return; }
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
          allowedRooms: [],
          dutySlots: [],
          maxPeriodsPerWeek: 24
        });
        if (nameEl) nameEl.value = '';
        saveConfig();
        renderTeachersTable();
        renderPreFlight();
      });
    }

    var wireModal = function (id, closeAttr, closeFn) {
      var m = doc.getElementById(id);
      if (!m) return null;
      m.addEventListener('click', function (e) { if (e.target === m) closeFn(); });
      doc.querySelectorAll('[' + closeAttr + ']').forEach(function (b) { b.addEventListener('click', closeFn); });
      return m;
    };

    var importStaffBtn = doc.getElementById('btn-sched-import-staff');
    if (importStaffBtn) importStaffBtn.addEventListener('click', openStaffImportModal);

    var staffModal = wireModal('sched-staff-modal', 'data-sched-staff-close', closeStaffImportModal);
    var repBtn = doc.getElementById('btn-sched-staff-replace');
    if (repBtn) repBtn.addEventListener('click', function () { applyStaffImport(true); });
    var addBtn = doc.getElementById('btn-sched-staff-append');
    if (addBtn) addBtn.addEventListener('click', function () { applyStaffImport(false); });

    var pickerModal = wireModal('sched-subj-picker-modal', 'data-sched-picker-close', closeSubjectPicker);
    var savePick = doc.getElementById('btn-sched-picker-save');
    if (savePick) savePick.addEventListener('click', saveSubjectPicker);

    var roomsModal = wireModal('sched-rooms-modal', 'data-sched-rooms-close', closeRoomsPicker);
    var qAll = doc.getElementById('btn-rooms-all');
    if (qAll) qAll.addEventListener('click', function () { setRoomsQuick(PRIMARY_ROOMS); });
    var qLow = doc.getElementById('btn-rooms-lower');
    if (qLow) qLow.addEventListener('click', function () { setRoomsQuick(['ป.1', 'ป.2', 'ป.3']); });
    var qUp = doc.getElementById('btn-rooms-upper');
    if (qUp) qUp.addEventListener('click', function () { setRoomsQuick(['ป.4', 'ป.5', 'ป.6']); });
    var saveRooms = doc.getElementById('btn-sched-rooms-save');
    if (saveRooms) saveRooms.addEventListener('click', saveRoomsPicker);

    var dutyModal = wireModal('sched-duty-modal', 'data-sched-duty-close', closeDutyPicker);
    var clearDuty = doc.getElementById('btn-sched-duty-clear');
    if (clearDuty) clearDuty.addEventListener('click', function () {
      var gridEl = doc.getElementById('sched-duty-grid');
      if (gridEl) gridEl.querySelectorAll('.sched-duty-cell').forEach(function (b) { b.classList.remove('active'); b.textContent = 'ว่าง'; });
    });
    var saveDuty = doc.getElementById('btn-sched-duty-save');
    if (saveDuty) saveDuty.addEventListener('click', saveDutyPicker);

    var cellModal = wireModal('sched-cell-modal', 'data-sched-cell-close', closeCellEditor);
    var saveCellBtn = doc.getElementById('btn-sched-cell-save');
    if (saveCellBtn) saveCellBtn.addEventListener('click', function () { saveCellEditor(false); });
    var clearCellBtn = doc.getElementById('btn-sched-cell-clear');
    if (clearCellBtn) clearCellBtn.addEventListener('click', function () { saveCellEditor(true); });

    // View mode toggle (Room <-> Teacher) + PNG export
    var btnModeRoom = doc.getElementById('btn-sched-mode-room');
    var btnModeTeacher = doc.getElementById('btn-sched-mode-teacher');
    var roomSel = doc.getElementById('sched-view-room');
    var teacherSel = doc.getElementById('sched-view-teacher');
    var syncModeUi = function () {
      if (btnModeRoom) btnModeRoom.classList.toggle('btn-primary', viewMode === 'room');
      if (btnModeTeacher) btnModeTeacher.classList.toggle('btn-primary', viewMode === 'teacher');
      if (roomSel) roomSel.hidden = viewMode !== 'room';
      if (teacherSel) teacherSel.hidden = viewMode !== 'teacher';
      if (lastGenerated) renderGeneratedGrid();
    };
    if (btnModeRoom) btnModeRoom.addEventListener('click', function () { viewMode = 'room'; syncModeUi(); });
    if (btnModeTeacher) btnModeTeacher.addEventListener('click', function () { viewMode = 'teacher'; syncTeacherViewSelect(); syncModeUi(); });
    if (roomSel) roomSel.addEventListener('change', renderGeneratedGrid);
    if (teacherSel) teacherSel.addEventListener('change', renderGeneratedGrid);

    var pngBtn = doc.getElementById('btn-sched-export-png');
    if (pngBtn) pngBtn.addEventListener('click', exportTimetablePng);

    var assignTbody = doc.getElementById('sched-assign-tbody');
    if (assignTbody) {
      assignTbody.addEventListener('change', function (e) {
        if (!e.target.classList.contains('sched-assign-sel')) return;
        var key = e.target.getAttribute('data-key');
        if (!key) return;
        if (!configState.teacherAssignments) configState.teacherAssignments = {};
        if (e.target.value) configState.teacherAssignments[key] = e.target.value;
        else delete configState.teacherAssignments[key];
        saveConfig();
        renderPreFlight();
        renderAssignmentMatrix();
      });
    }
    var autoAssignBtn = doc.getElementById('btn-sched-assign-auto');
    if (autoAssignBtn) {
      autoAssignBtn.addEventListener('click', function () {
        configState.teacherAssignments = global.AcademicScheduler.autoSuggestAssignments(configState);
        saveConfig();
        renderPreFlight();
        renderAssignmentMatrix();
      });
    }
    var clearAssignBtn = doc.getElementById('btn-sched-assign-clear');
    if (clearAssignBtn) {
      clearAssignBtn.addEventListener('click', function () {
        configState.teacherAssignments = {};
        saveConfig();
        renderPreFlight();
        renderAssignmentMatrix();
      });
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
          term: String(configState.term || '1'),
          teachers: configState.teachers,
          rooms: configState.rooms,
          subjects: configState.subjects,
          teacherAssignments: configState.teacherAssignments || {},
          dutyBlocks: dutyBlocks
        });
        syncTeacherViewSelect();
        saveLastGenerated();
        renderGeneratedGrid();
        var applyBtn = doc.getElementById('btn-sched-apply');
        if (applyBtn) applyBtn.disabled = false;
        setAcademicMascot('cheer', 'เย้! จัดตารางสอนอัตโนมัติได้ ' + lastGenerated.stats.placedCount + ' คาบ แตะแก้เฉพาะคาบที่อยากปรับ สลับดูรายชั้น/รายครู หรือกดส่งออก PNG ได้เลยครับ!');
        if (global.ChaomMascot && !lastGenerated.unplaced.length) global.ChaomMascot.celebrate();
      });
    }

    var btnApply = doc.getElementById('btn-sched-apply');
    if (btnApply) {
      btnApply.addEventListener('click', function () {
        if (!lastGenerated || !global.AcademicAppBridge) return;
        var dutyBlocks = [];
        (configState.teachers || []).forEach(function (t) {
          (t.dutySlots || []).forEach(function (ds) {
            var parts = String(ds).split('|');
            if (parts.length === 2) {
              dutyBlocks.push({ teacher_id: t.email, day_of_week: Number(parts[0]), slot_code: String(parts[1]).toUpperCase(), cover_own_class: false });
            }
          });
        });
        global.AcademicAppBridge.applyGeneratedTimetable(lastGenerated.entries, {
          teachers: configState.teachers,
          dutyBlocks: dutyBlocks,
          term: configState.term || '1'
        });
        setAcademicMascot('cheer', 'บันทึกตารางสอน + รายชื่อครู + เวรอาหารกลางวันเรียบร้อย! แท็บ "จัดสอนแทนประจำวัน" พร้อมใช้งานทันทีครับ');
      });
    }

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (staffModal && !staffModal.hidden) closeStaffImportModal();
        if (pickerModal && !pickerModal.hidden) closeSubjectPicker();
        if (roomsModal && !roomsModal.hidden) closeRoomsPicker();
        if (dutyModal && !dutyModal.hidden) closeDutyPicker();
        if (cellModal && !cellModal.hidden) closeCellEditor();
      }
    });

    global.addEventListener('academic:statechange', renderAvailabilityMatrix);
  }

  if (global.document) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', wire);
    else wire();
  }
})(typeof window !== 'undefined' ? window : globalThis);
