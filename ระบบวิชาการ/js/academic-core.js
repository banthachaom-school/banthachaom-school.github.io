(function(global) {
  'use strict';

  var PRIMARY_SLOTS = [
    { code: 'P1', label: 'คาบ 1', time: '08:30–09:30' },
    { code: 'P2', label: 'คาบ 2', time: '09:30–10:30' },
    { code: 'P3', label: 'คาบ 3', time: '10:30–11:30' },
    { code: 'P4', label: 'คาบ 4', time: '12:30–13:30' },
    { code: 'P5', label: 'คาบ 5', time: '13:30–14:30' },
    { code: 'P6', label: 'คาบ 6', time: '14:30–15:30' }
  ];

  var KINDERGARTEN_SLOTS = [
    { code: 'AM', label: 'ช่วงเช้า', time: '08:30–11:30' },
    { code: 'PM', label: 'ช่วงบ่าย', time: '12:30–15:00' }
  ];

  var ALLOWED_ABSENCE_CATEGORIES = ['ลา', 'ไปราชการ', 'ติดภารกิจ'];
  var STUDENT_CODE_RE = /^[0-9]{1,24}$/;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function sanitizeAbsenceCategory(raw) {
    var clean = String(raw || '').trim();
    return ALLOWED_ABSENCE_CATEGORIES.indexOf(clean) !== -1 ? clean : 'ลา';
  }

  function normalizeStudentCode(raw) {
    return String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
  }

  function inferLevelGroup(classroom) {
    var s = String(classroom || '').trim();
    if (/^(อ\.|อนุบาล|K)/i.test(s)) return 'kindergarten';
    return 'primary';
  }

  function splitThaiFullName(fullName) {
    var s = String(fullName || '').trim().replace(/\s+/g, ' ');
    var prefix = '';
    var m = s.match(/^(ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง)\s*/);
    if (m) {
      prefix = m[1];
      s = s.slice(m[0].length).trim();
    }
    var parts = s.split(' ');
    return {
      prefix: prefix || 'ด.ช.',
      first_name: parts[0] || '',
      last_name: parts.slice(1).join(' ') || ''
    };
  }

  function inferClassroomFromFilename(filename) {
    var name = String(filename || '').trim();
    if (!name) return '';
    // F3: Require dot after Thai abbreviation and digit boundary so 2569 is not parsed as room /25
    var mKg = name.match(/(?:อนุบาล|อ\.)\s*([1-3])(?![0-9])(?:[_\-\/\s]+([1-9][0-9]?)(?![0-9]))?/);
    if (mKg) return 'อ.' + mKg[1] + (mKg[2] ? '/' + mKg[2] : '');
    var mPr = name.match(/(?:ประถมศึกษาปีที่|ประถม|ป\.)\s*([1-6])(?![0-9])(?:[_\-\/\s]+([1-9][0-9]?)(?![0-9]))?/);
    if (mPr) return 'ป.' + mPr[1] + (mPr[2] ? '/' + mPr[2] : '');
    var mSc = name.match(/(?:มัธยมศึกษาปีที่|มัธยม|ม\.)\s*([1-6])(?![0-9])(?:[_\-\/\s]+([1-9][0-9]?)(?![0-9]))?/);
    if (mSc) return 'ม.' + mSc[1] + (mSc[2] ? '/' + mSc[2] : '');
    return '';
  }

  function detectColumnMap(headers) {
    var map = { code: -1, prefix: -1, first: -1, last: -1, fullName: -1, classroom: -1, roomNo: -1, studentNo: -1 };
    (headers || []).forEach(function(h, idx) {
      var s = String(h || '').trim().toLowerCase();
      if (map.code === -1 && /(เลขประจำตัว|รหัสนักเรียน|student.?id|student.?code|รหัส)/.test(s)) map.code = idx;
      else if (map.fullName === -1 && /(ชื่อ\s*[-–—\/]?\s*(นาม)?สกุล|full.?name)/.test(s)) map.fullName = idx;
      else if (map.prefix === -1 && /(คำนำหน้า|prefix)/.test(s)) map.prefix = idx;
      else if (map.first === -1 && /(^ชื่อ$|ชื่อจริง|first.?name|ชื่อนักเรียน)/.test(s)) map.first = idx;
      else if (map.last === -1 && /(นามสกุล|สกุล|last.?name)/.test(s)) map.last = idx;
      else if (map.classroom === -1 && /(ชั้น|ระดับชั้น|classroom|grade)/.test(s)) map.classroom = idx;
      else if (map.roomNo === -1 && /(^ห้อง$|ห้องเรียน|room)/.test(s)) map.roomNo = idx;
      else if (map.studentNo === -1 && /(เลขที่|^no\.?$|student.?no)/.test(s)) map.studentNo = idx;
    });
    return map;
  }

  function findHeaderRowIndex(matrix) {
    var limit = Math.min((matrix || []).length, 15);
    for (var i = 0; i < limit; i++) {
      var m = detectColumnMap(matrix[i]);
      if (m.code >= 0 && (m.first >= 0 || m.fullName >= 0 || m.classroom >= 0)) return i;
    }
    return 0;
  }

  function parseQinfoRows(rawRows, colMap, opts) {
    var options = opts || {};
    var defaultClassroom = String(options.defaultClassroom || '').trim();
    var valid = [];
    var invalid = [];
    var duplicates = [];
    var seen = Object.create(null);
    var leadingZeroSuspects = [];

    (rawRows || []).forEach(function(row, idx) {
      if (!Array.isArray(row)) return;
      var code = colMap.code >= 0 ? normalizeStudentCode(row[colMap.code]) : '';
      if (!code && row.every(function(c) { return String(c == null ? '' : c).trim() === ''; })) return;

      var prefix = colMap.prefix >= 0 ? String(row[colMap.prefix] || '').trim() : '';
      var first = colMap.first >= 0 ? String(row[colMap.first] || '').trim() : '';
      var last = colMap.last >= 0 ? String(row[colMap.last] || '').trim() : '';
      if ((!first || !last) && colMap.fullName >= 0) {
        var split = splitThaiFullName(row[colMap.fullName]);
        if (!prefix) prefix = split.prefix;
        if (!first) first = split.first_name;
        if (!last) last = split.last_name;
      }

      var classroom = colMap.classroom >= 0 ? String(row[colMap.classroom] || '').trim() : '';
      var roomNo = colMap.roomNo >= 0 ? String(row[colMap.roomNo] || '').trim() : '';
      if (!classroom && defaultClassroom) classroom = defaultClassroom;
      if (classroom && roomNo && classroom.indexOf('/') === -1 && /^[0-9]+$/.test(roomNo)) {
        classroom = classroom + '/' + roomNo;
      }
      var studentNoRaw = colMap.studentNo >= 0 ? String(row[colMap.studentNo] || '').trim() : '';
      var studentNo = /^[0-9]{1,3}$/.test(studentNoRaw) ? parseInt(studentNoRaw, 10) : null;

      if (!STUDENT_CODE_RE.test(code) || code.length < 2 || /^0+$/.test(code) || !first || !last || !classroom) {
        invalid.push({
          rowIndex: idx + 2,
          code: code,
          reason: (!code || code.length < 2 || /^0+$/.test(code)) ? 'เลขประจำตัวไม่สมบูรณ์ (เช่น 0 หรือว่าง)' : 'ข้อมูลไม่ครบหรือเลขประจำตัวไม่ถูกต้อง'
        });
        return;
      }
      if (seen[code]) {
        duplicates.push({ rowIndex: idx + 2, code: code });
        return;
      }
      seen[code] = true;
      if (code.length < 4 && code.charAt(0) !== '0') {
        leadingZeroSuspects.push(code);
      }

      valid.push({
        school_student_number: code,
        prefix: prefix || 'ด.ช.',
        first_name: first,
        last_name: last,
        level_group: inferLevelGroup(classroom),
        classroom: classroom,
        student_no: studentNo
      });
    });

    return {
      valid: valid,
      invalid: invalid,
      duplicates: duplicates,
      leadingZeroSuspects: leadingZeroSuspects
    };
  }

  function computeImportDiff(existingStudents, incomingRows) {
    var existingMap = Object.create(null);
    (existingStudents || []).forEach(function(st) {
      existingMap[st.school_student_number] = st;
    });
    var seen = Object.create(null);
    var added = [];
    var updated = [];
    var unchanged = [];

    (incomingRows || []).forEach(function(row) {
      seen[row.school_student_number] = true;
      var prev = existingMap[row.school_student_number];
      if (!prev) {
        added.push(row);
      } else if (
        prev.prefix !== row.prefix ||
        prev.first_name !== row.first_name ||
        prev.last_name !== row.last_name ||
        prev.classroom !== row.classroom ||
        prev.student_no !== row.student_no ||
        prev.status !== 'active'
      ) {
        updated.push({ before: prev, after: row });
      } else {
        unchanged.push(row);
      }
    });

    var missing = (existingStudents || []).filter(function(st) {
      return st.status === 'active' && !seen[st.school_student_number];
    });

    return { added: added, updated: updated, unchanged: unchanged, missing: missing };
  }

  function getLunchDutyAlerts(absentTeacherIds, dutyBlocks, dayOfWeek) {
    var absentSet = Object.create(null);
    (absentTeacherIds || []).forEach(function(id) { absentSet[id] = true; });
    var alerted = Object.create(null);
    var alerts = [];
    (dutyBlocks || []).forEach(function(b) {
      if (b.duty_type === 'lunch_prep' && Number(b.day_of_week) === Number(dayOfWeek) && absentSet[b.teacher_id] && !alerted[b.teacher_id]) {
        alerted[b.teacher_id] = true;
        alerts.push({ teacher_id: b.teacher_id, slot_code: b.slot_code, note: b.note || 'เวรทำอาหารกลางวันช่วงเช้า' });
      }
    });
    return alerts;
  }

  function buildSubstituteQueue(opts) {
    var dayOfWeek = Number(opts.dayOfWeek);
    var absentMap = Object.create(null);
    (opts.absentTeachers || []).forEach(function(a) {
      absentMap[a.teacher_id] = {
        absence_source: a.absence_source || 'manual',
        absence_category: sanitizeAbsenceCategory(a.absence_category)
      };
    });

    var dutyCoverMap = Object.create(null);
    (opts.dutyBlocks || []).forEach(function(b) {
      if (Number(b.day_of_week) === dayOfWeek && b.needs_cover_own_classes) {
        dutyCoverMap[b.teacher_id + '|' + b.slot_code] = b;
      }
    });

    var queue = [];
    (opts.timetable || []).forEach(function(t) {
      if (Number(t.day_of_week) !== dayOfWeek) return;
      var abs = absentMap[t.teacher_id];
      var dutyCover = dutyCoverMap[t.teacher_id + '|' + t.slot_code];
      if (!abs && !dutyCover) return;
      queue.push({
        level_group: t.level_group,
        slot_code: t.slot_code,
        classroom: t.classroom,
        subject_label: t.subject_label,
        absent_teacher_id: t.teacher_id,
        absence_source: abs ? abs.absence_source : 'manual',
        absence_category: abs ? abs.absence_category : 'ติดภารกิจ',
        reason_hint: abs ? abs.absence_category : 'ติดเวรอาหารกลางวัน'
      });
    });

    var slotOrder = { P1: 1, P2: 2, P3: 3, P4: 4, P5: 5, P6: 6, AM: 1, PM: 2 };
    queue.sort(function(a, b) {
      if (a.level_group !== b.level_group) return a.level_group === 'primary' ? -1 : 1;
      var diff = (slotOrder[a.slot_code] || 99) - (slotOrder[b.slot_code] || 99);
      if (diff !== 0) return diff;
      return String(a.classroom).localeCompare(String(b.classroom), 'th');
    });
    return queue;
  }

  function rankSubstituteCandidates(opts) {
    var slot = opts.slot;
    var dayOfWeek = Number(opts.dayOfWeek);
    var absentSet = Object.create(null);
    (opts.absentIds || []).forEach(function(id) { absentSet[id] = true; });

    var busySet = Object.create(null);
    (opts.timetable || []).forEach(function(t) {
      if (Number(t.day_of_week) === dayOfWeek && t.slot_code === slot.slot_code) {
        busySet[t.teacher_id] = true;
      }
    });
    (opts.alreadyAssignedIds || []).forEach(function(id) { busySet[id] = true; });

    var dutyMap = Object.create(null);
    (opts.dutyBlocks || []).forEach(function(b) {
      if (Number(b.day_of_week) === dayOfWeek && b.slot_code === slot.slot_code) {
        dutyMap[b.teacher_id] = b;
      }
    });

    var counts = opts.monthlyCounts || {};
    var list = [];
    (opts.teachers || []).forEach(function(tc) {
      if (absentSet[tc.id] || busySet[tc.id]) return;
      var duty = dutyMap[tc.id] || null;
      list.push({
        id: tc.id,
        name: tc.name,
        level_group: tc.level_group || 'primary',
        monthlyCount: Number(counts[tc.id] || 0),
        dutyBlocked: !!(duty && duty.duty_type === 'lunch_prep'),
        dutyLabel: duty ? (duty.duty_type === 'lunch_prep' ? '🍱 เวรอาหารกลางวัน' : '📋 ติดเวรอื่น') : ''
      });
    });

    list.sort(function(a, b) {
      if (a.dutyBlocked !== b.dutyBlocked) return a.dutyBlocked ? 1 : -1;
      var aSame = a.level_group === slot.level_group ? 0 : 1;
      var bSame = b.level_group === slot.level_group ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;
      if (a.monthlyCount !== b.monthlyCount) return a.monthlyCount - b.monthlyCount;
      return String(a.name).localeCompare(String(b.name), 'th');
    });
    return list;
  }

  function getSlotMeta(levelGroup, slotCode) {
    var arr = levelGroup === 'kindergarten' ? KINDERGARTEN_SLOTS : PRIMARY_SLOTS;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].code === slotCode) return arr[i];
    }
    return { code: slotCode, label: slotCode, time: '' };
  }

  function formatLineSummaryText(plan) {
    var lines = [];
    lines.push('📋 ตารางสอนแทน โรงเรียนบ้านท่าชะอม');
    lines.push('📅 ' + (plan.dateLabel || plan.planDate || ''));
    if (plan.absentList && plan.absentList.length) {
      var absText = plan.absentList.map(function(a) {
        return a.name + ' (' + sanitizeAbsenceCategory(a.category) + ')';
      }).join(', ');
      lines.push('👤 ครูที่ไม่อยู่: ' + absText);
    }
    var renderGroup = function(title, group) {
      var items = (plan.slots || []).filter(function(s) { return s.level_group === group; });
      if (!items.length) return;
      lines.push('');
      lines.push(title);
      items.forEach(function(s) {
        var meta = getSlotMeta(group, s.slot_code);
        var who = s.resolution_type === 'merge_classroom'
          ? 'ควบรวมกับ ' + (s.merge_target_classroom || '-')
          : (s.substitute_teacher_name || 'ยังไม่ระบุ') + (s.resolution_type === 'staff_cover' ? ' (เวรดูแลแทน)' : '');
        lines.push('• ' + meta.label + ' (' + meta.time + ') | ' + s.classroom + ' ' + s.subject_label + ' → ' + who);
      });
    };
    renderGroup('📘 สายประถม (6 คาบ)', 'primary');
    renderGroup('🧸 สายอนุบาล (เช้า/บ่าย)', 'kindergarten');
    return lines.join('\n');
  }

  function parseTimetableRows(matrix, teachers) {
    var teacherByName = Object.create(null);
    (teachers || []).forEach(function(t) {
      var n = String(t.name || '').trim().replace(/\s+/g, ' ');
      if (n) teacherByName[n] = t.id;
    });
    var dayMap = {
      '1': 1, 'จันทร์': 1, 'วันจันทร์': 1,
      '2': 2, 'อังคาร': 2, 'วันอังคาร': 2,
      '3': 3, 'พุธ': 3, 'วันพุธ': 3,
      '4': 4, 'พฤหัสบดี': 4, 'วันพฤหัสบดี': 4, 'พฤหัส': 4,
      '5': 5, 'ศุกร์': 5, 'วันศุกร์': 5
    };
    var slotMap = {
      'P1': 'P1', '1': 'P1', 'คาบ 1': 'P1', 'คาบ1': 'P1',
      'P2': 'P2', '2': 'P2', 'คาบ 2': 'P2', 'คาบ2': 'P2',
      'P3': 'P3', '3': 'P3', 'คาบ 3': 'P3', 'คาบ3': 'P3',
      'P4': 'P4', '4': 'P4', 'คาบ 4': 'P4', 'คาบ4': 'P4',
      'P5': 'P5', '5': 'P5', 'คาบ 5': 'P5', 'คาบ5': 'P5',
      'P6': 'P6', '6': 'P6', 'คาบ 6': 'P6', 'คาบ6': 'P6',
      'AM': 'AM', 'เช้า': 'AM', 'ช่วงเช้า': 'AM',
      'PM': 'PM', 'บ่าย': 'PM', 'ช่วงบ่าย': 'PM'
    };
    var valid = [];
    var invalid = [];
    (matrix || []).forEach(function(row, idx) {
      if (!Array.isArray(row) || row.every(function(c) { return !String(c || '').trim(); })) return;
      var c0 = String(row[0] || '').trim();
      if (idx === 0 && /(ระดับ|วัน|day|level)/i.test(c0)) return;
      var rawLv = c0.toLowerCase();
      var lv = (rawLv === 'kindergarten' || rawLv.indexOf('อนุบาล') !== -1) ? 'kindergarten' : 'primary';
      var dow = dayMap[String(row[1] || '').trim()] || 0;
      var slotRaw = String(row[2] || '').trim().toUpperCase();
      var slot = slotMap[slotRaw] || slotMap[String(row[2] || '').trim()] || '';
      var room = String(row[3] || '').trim();
      var subj = String(row[4] || '').trim();
      var tRaw = String(row[5] || '').trim().replace(/\s+/g, ' ');
      var hasRoster = Object.keys(teacherByName).length > 0;
      var tid = teacherByName[tRaw] || (hasRoster ? '' : tRaw);
      var validSlot = (lv === 'primary' && /^P[1-6]$/.test(slot)) || (lv === 'kindergarten' && (slot === 'AM' || slot === 'PM'));
      if (!dow || !validSlot || !room || !subj || !tid) {
        invalid.push({
          rowIndex: idx + 1,
          reason: (!tid && hasRoster && tRaw) ? 'ไม่พบชื่อครู "' + tRaw + '" ในทำเนียบ' : 'วัน/คาบ/ชั้น/วิชา/ครู ไม่ถูกต้องหรือสลับกลุ่มระดับชั้น'
        });
        return;
      }
      valid.push({ level_group: lv, day_of_week: dow, slot_code: slot, classroom: room, subject_label: subj, teacher_id: tid });
    });
    return { valid: valid, invalid: invalid };
  }

  global.AcademicCore = Object.freeze({
    PRIMARY_SLOTS: PRIMARY_SLOTS,
    KINDERGARTEN_SLOTS: KINDERGARTEN_SLOTS,
    ALLOWED_ABSENCE_CATEGORIES: ALLOWED_ABSENCE_CATEGORIES,
    esc: esc,
    sanitizeAbsenceCategory: sanitizeAbsenceCategory,
    normalizeStudentCode: normalizeStudentCode,
    inferLevelGroup: inferLevelGroup,
    inferClassroomFromFilename: inferClassroomFromFilename,
    detectColumnMap: detectColumnMap,
    findHeaderRowIndex: findHeaderRowIndex,
    parseQinfoRows: parseQinfoRows,
    parseTimetableRows: parseTimetableRows,
    computeImportDiff: computeImportDiff,
    getLunchDutyAlerts: getLunchDutyAlerts,
    buildSubstituteQueue: buildSubstituteQueue,
    rankSubstituteCandidates: rankSubstituteCandidates,
    getSlotMeta: getSlotMeta,
    formatLineSummaryText: formatLineSummaryText
  });
})(typeof window !== 'undefined' ? window : globalThis);
