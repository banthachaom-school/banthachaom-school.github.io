/* ============================================================================
   Ban Tha Cha-om Academic Timetable Scheduler & 5-Factor Substitute Engine
   Implements BLUEPRINT-timetable-scheduler.md (Scrutinize F1-F6):
   - 3 room modes: homeroom_only (อ.1-อ.3), homeroom_core (ป.1), rotation (ป.2-ป.6)
   - Tiered teacher capabilities: primarySubjects (วิชาเอก) + secondarySubjects (สอนเสริม)
   - Pre-Flight Capacity Analyzer (missing majors & overload warnings)
   - Constraint-aware generator + School-wide Teacher Availability Matrix
   - 5-factor 1-Tap Substitute Ranking
   ============================================================================ */
(function (global) {
  'use strict';

  var DAYS = [1, 2, 3, 4, 5];
  var DAY_NAMES = { 1: 'จันทร์', 2: 'อังคาร', 3: 'พุธ', 4: 'พฤหัสบดี', 5: 'ศุกร์' };
  var PRIMARY_SLOTS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
  var MORNING_SLOTS = ['P1', 'P2', 'P3'];
  var AFTERNOON_SLOTS = ['P4', 'P5', 'P6'];
  var KG_SLOTS = ['AM', 'PM'];

  var DEFAULT_SUBJECTS = [
    { name: 'ภาษาไทย', group: 'ภาษาไทย', lowerPeriods: 5, upperPeriods: 4, periodsPerWeek: 5, termScope: 'both', preferWindow: 'morning', allowCombined: false, enabled: true },
    { name: 'คณิตศาสตร์', group: 'คณิตศาสตร์', lowerPeriods: 5, upperPeriods: 4, periodsPerWeek: 5, termScope: 'both', preferWindow: 'morning', allowCombined: false, enabled: true },
    { name: 'ภาษาอังกฤษ', group: 'ภาษาต่างประเทศ', lowerPeriods: 4, upperPeriods: 3, periodsPerWeek: 4, termScope: 'both', preferWindow: 'morning', allowCombined: false, enabled: true },
    { name: 'วิทยาศาสตร์และเทคโนโลยี', group: 'วิทยาศาสตร์และเทคโนโลยี', lowerPeriods: 2, upperPeriods: 3, periodsPerWeek: 3, termScope: 'both', preferWindow: 'any', allowCombined: false, enabled: true },
    { name: 'วิทยาการคำนวณ/คอมพิวเตอร์', group: 'วิทยาศาสตร์และเทคโนโลยี', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'any', allowCombined: false, enabled: true },
    { name: 'สังคมศึกษา ศาสนา และวัฒนธรรม', group: 'สังคมศึกษาฯ', lowerPeriods: 1, upperPeriods: 2, periodsPerWeek: 2, termScope: 'both', preferWindow: 'any', allowCombined: false, enabled: true },
    { name: 'ประวัติศาสตร์', group: 'สังคมศึกษาฯ', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'any', allowCombined: false, enabled: true },
    { name: 'สุขศึกษาและพลศึกษา', group: 'สุขศึกษาและพลศึกษา', lowerPeriods: 2, upperPeriods: 2, periodsPerWeek: 2, termScope: 'both', preferWindow: 'afternoon', allowCombined: false, enabled: true },
    { name: 'ศิลปะ (ทัศนศิลป์/ดนตรี/นาฏศิลป์)', group: 'ศิลปะ', lowerPeriods: 2, upperPeriods: 2, periodsPerWeek: 2, termScope: 'both', preferWindow: 'afternoon', allowCombined: false, enabled: true },
    { name: 'การงานอาชีพ', group: 'การงานอาชีพ', lowerPeriods: 1, upperPeriods: 2, periodsPerWeek: 1, termScope: 'both', preferWindow: 'afternoon', allowCombined: false, enabled: true },
    { name: 'แนะแนว', group: 'กิจกรรมพัฒนาผู้เรียน', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'afternoon', allowCombined: false, enabled: true },
    { name: 'ลูกเสือ–เนตรนารี', group: 'กิจกรรมพัฒนาผู้เรียน', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'afternoon', allowCombined: true, enabled: true },
    { name: 'ชุมนุม/ลดเวลาเรียน', group: 'กิจกรรมพัฒนาผู้เรียน', lowerPeriods: 2, upperPeriods: 2, periodsPerWeek: 2, termScope: 'both', preferWindow: 'afternoon', allowCombined: true, enabled: true },
    { name: 'หน้าที่พลเมือง', group: 'สังคมศึกษาฯ', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'any', allowCombined: false, enabled: true },
    { name: 'ภาษาต่างประเทศเพิ่มเติม', group: 'ภาษาต่างประเทศ', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'any', allowCombined: false, enabled: true }
  ];

  function isLowerPrimary(classroom) {
    return /^ป\.?\s*[123](?:\b|\/)/.test(String(classroom || '').trim());
  }

  function isSubjectActiveInTerm(subj, term) {
    if (!subj || subj.enabled === false) return false;
    var scope = String(subj.termScope || 'both');
    if (scope === 'both' || !term) return true;
    return scope === String(term);
  }

  function periodsForRoom(subj, classroom, term) {
    if (!isSubjectActiveInTerm(subj, term)) return 0;
    var val = isLowerPrimary(classroom)
      ? (subj.lowerPeriods != null ? subj.lowerPeriods : subj.periodsPerWeek)
      : (subj.upperPeriods != null ? subj.upperPeriods : subj.periodsPerWeek);
    return Math.max(0, Number(val) || 0);
  }

  function canTeachRoom(teacher, classroom) {
    var allowed = listFrom(teacher && teacher.allowedRooms);
    if (!allowed.length) return true;
    return allowed.indexOf(String(classroom || '').trim()) !== -1;
  }

  function getActiveSubjects(list, term) {
    return (Array.isArray(list) ? list : DEFAULT_SUBJECTS).filter(function (s) {
      if (!isSubjectActiveInTerm(s, term)) return false;
      var lp = s.lowerPeriods != null ? Number(s.lowerPeriods) : Number(s.periodsPerWeek || 0);
      var up = s.upperPeriods != null ? Number(s.upperPeriods) : Number(s.periodsPerWeek || 0);
      return lp > 0 || up > 0;
    });
  }

  function isNonTeachingStaff(staffRow) {
    var grp = norm((staffRow && staffRow.subject_group) || '');
    var pos = norm((staffRow && staffRow.position) || '');
    var txt = grp + ' ' + pos;
    return /ผู้บริหาร|ผู้อำนวยการ|นักการ|ภารโรง|แม่บ้าน|ธุรการ|เจ้าหน้าที่|พนักงานขับรถ|ยาม/.test(txt);
  }

  function mapStaffGroupToSubjects(subjectGroup, position) {
    var txt = norm(subjectGroup) + ' ' + norm(position);
    var out = [];
    var add = function (name) { if (out.indexOf(name) === -1) out.push(name); };
    if (/ภาษาไทย/.test(txt)) add('ภาษาไทย');
    if (/คณิต/.test(txt)) add('คณิตศาสตร์');
    if (/วิทย์|วิทยาศาสตร์/.test(txt)) add('วิทยาศาสตร์และเทคโนโลยี');
    if (/คอมพิวเตอร์|เทคโนโลยี|วิทยาการคำนวณ/.test(txt)) add('วิทยาการคำนวณ/คอมพิวเตอร์');
    if (/สังคม|พุทธ|ศาสนา/.test(txt)) { add('สังคมศึกษา ศาสนา และวัฒนธรรม'); add('ประวัติศาสตร์'); }
    if (/ประวัติศาสตร์/.test(txt)) add('ประวัติศาสตร์');
    if (/สุขศึกษา|พลศึกษา|พละ/.test(txt)) add('สุขศึกษาและพลศึกษา');
    if (/ศิลปะ|ดนตรี|นาฏศิลป์/.test(txt)) add('ศิลปะ (ทัศนศิลป์/ดนตรี/นาฏศิลป์)');
    if (/การงาน|เกษตร|อาชีพ/.test(txt)) add('การงานอาชีพ');
    if (/อังกฤษ|ต่างประเทศ/.test(txt)) add('ภาษาอังกฤษ');
    if (/แนะแนว/.test(txt)) add('แนะแนว');
    if (/ปฐมวัย|อนุบาล/.test(txt)) add('กิจกรรมอนุบาล');
    return out;
  }

  var DEFAULT_ROOMS = [
    { classroom: 'อ.1', level: 'kindergarten', mode: 'homeroom_only', coreSubjects: [] },
    { classroom: 'อ.2', level: 'kindergarten', mode: 'homeroom_only', coreSubjects: [] },
    { classroom: 'อ.3', level: 'kindergarten', mode: 'homeroom_only', coreSubjects: [] },
    { classroom: 'ป.1', level: 'primary', mode: 'homeroom_core', coreSubjects: ['ภาษาไทย', 'ภาษาอังกฤษ'] },
    { classroom: 'ป.2', level: 'primary', mode: 'rotation', coreSubjects: [] },
    { classroom: 'ป.3', level: 'primary', mode: 'rotation', coreSubjects: [] },
    { classroom: 'ป.4', level: 'primary', mode: 'rotation', coreSubjects: [] },
    { classroom: 'ป.5', level: 'primary', mode: 'rotation', coreSubjects: [] },
    { classroom: 'ป.6', level: 'primary', mode: 'rotation', coreSubjects: [] }
  ];

  function norm(v) {
    return String(v == null ? '' : v).trim().toLowerCase();
  }

  function listFrom(val) {
    if (Array.isArray(val)) return val.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
    if (typeof val === 'string') return val.split(/[,、\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    return [];
  }

  function hasSubject(list, subjectName) {
    var target = norm(subjectName);
    if (!target) return false;
    return listFrom(list).some(function (s) {
      var k = norm(s);
      return k === target || (k.length >= 2 && (target.indexOf(k) !== -1 || k.indexOf(target) !== -1));
    });
  }

  function buildDutySet(dutyBlocks) {
    var set = {};
    (dutyBlocks || []).forEach(function (d) {
      var key = norm(d.teacher_email || d.email) + '|' + Number(d.day_of_week) + '|' + String(d.slot_code || '').toUpperCase();
      set[key] = true;
    });
    return set;
  }

  function isDutyBlocked(dutySet, teacherEmail, day, slot) {
    return !!dutySet[norm(teacherEmail) + '|' + Number(day) + '|' + String(slot || '').toUpperCase()];
  }

  function getAssignedTeacherEmail(assignments, subjectName, classroom) {
    if (!assignments || typeof assignments !== 'object') return '';
    var v = assignments[String(subjectName || '').trim() + '|' + String(classroom || '').trim()];
    return v ? String(v).trim() : '';
  }

  function autoSuggestAssignments(config) {
    var teachers = (config && config.teachers) || [];
    var rooms = (config && config.rooms) || DEFAULT_ROOMS;
    var term = (config && config.term) || '1';
    var subjects = getActiveSubjects((config && config.subjects) || DEFAULT_SUBJECTS, term);
    var existing = Object.assign({}, (config && config.teacherAssignments) || {});
    var primaryRooms = rooms.filter(function (r) { return r.level === 'primary'; });
    var primaryTeachers = teachers.filter(function (t) { return !String(t.homeroom || '').trim().startsWith('อ.'); });
    var loadMap = {};
    primaryTeachers.forEach(function (t) { loadMap[norm(t.email)] = 0; });

    // Count existing pinned loads first
    primaryRooms.forEach(function (room) {
      subjects.forEach(function (subj) {
        var cnt = periodsForRoom(subj, room.classroom, term);
        if (!cnt) return;
        var pin = getAssignedTeacherEmail(existing, subj.name, room.classroom);
        if (pin && loadMap[norm(pin)] != null) loadMap[norm(pin)] += cnt;
      });
    });

    primaryRooms.forEach(function (room) {
      var hrTeacher = primaryTeachers.find(function (t) { return String(t.homeroom || '').trim() === room.classroom; });
      var coreList = listFrom(room.coreSubjects);
      subjects.forEach(function (subj) {
        var cnt = periodsForRoom(subj, room.classroom, term);
        if (!cnt) return;
        var key = subj.name + '|' + room.classroom;
        if (existing[key]) return;
        var isCore = room.mode === 'homeroom_core' && hasSubject(coreList, subj.name);
        if (isCore && hrTeacher && canTeachRoom(hrTeacher, room.classroom)) {
          existing[key] = hrTeacher.email;
          loadMap[norm(hrTeacher.email)] = (loadMap[norm(hrTeacher.email)] || 0) + cnt;
          return;
        }
        var pool = primaryTeachers.filter(function (t) { return canTeachRoom(t, room.classroom) && hasSubject(t.primarySubjects, subj.name); });
        if (!pool.length) {
          pool = primaryTeachers.filter(function (t) { return canTeachRoom(t, room.classroom) && hasSubject(t.secondarySubjects, subj.name); });
        }
        if (!pool.length) return;
        pool.sort(function (a, b) {
          var ra = (Math.max(1, Number(a.maxPeriodsPerWeek) || 24) - (loadMap[norm(a.email)] || 0));
          var rb = (Math.max(1, Number(b.maxPeriodsPerWeek) || 24) - (loadMap[norm(b.email)] || 0));
          return rb - ra;
        });
        existing[key] = pool[0].email;
        loadMap[norm(pool[0].email)] = (loadMap[norm(pool[0].email)] || 0) + cnt;
      });
    });
    return existing;
  }

  function analyzeCapacity(config) {
    var teachers = (config && config.teachers) || [];
    var rooms = (config && config.rooms) || DEFAULT_ROOMS;
    var term = (config && config.term) || '1';
    var assignments = (config && config.teacherAssignments) || {};
    var subjects = getActiveSubjects((config && config.subjects) || DEFAULT_SUBJECTS, term);
    var primaryRooms = rooms.filter(function (r) { return r.level === 'primary'; });
    var lowerPerRoom = subjects.reduce(function (sum, s) { return sum + periodsForRoom(s, 'ป.1', term); }, 0);
    var upperPerRoom = subjects.reduce(function (sum, s) { return sum + periodsForRoom(s, 'ป.4', term); }, 0);
    var periodsPerRoom = Math.max(lowerPerRoom, upperPerRoom);

    var requiredBySubject = {};
    var roomsBySubject = {};
    var pinnedLoadByEmail = {};
    var totalRequired = 0;
    primaryRooms.forEach(function (room) {
      subjects.forEach(function (subj) {
        var count = periodsForRoom(subj, room.classroom, term);
        if (!count) return;
        requiredBySubject[subj.name] = (requiredBySubject[subj.name] || 0) + count;
        if (!roomsBySubject[subj.name]) roomsBySubject[subj.name] = [];
        roomsBySubject[subj.name].push(room.classroom);
        totalRequired += count;
        var pinEmail = getAssignedTeacherEmail(assignments, subj.name, room.classroom);
        if (pinEmail) pinnedLoadByEmail[norm(pinEmail)] = (pinnedLoadByEmail[norm(pinEmail)] || 0) + count;
      });
    });

    var primaryTeachers = teachers.filter(function (t) {
      var hr = String(t.homeroom || '').trim();
      return !hr.startsWith('อ.');
    });
    var teacherByNormEmail = {};
    primaryTeachers.forEach(function (t) { teacherByNormEmail[norm(t.email)] = t; });

    var totalCapacity = primaryTeachers.reduce(function (sum, t) {
      return sum + Math.max(1, Number(t.maxPeriodsPerWeek) || 22);
    }, 0);

    var missingMajors = [];
    var missingByRoom = [];
    var helperReliant = [];
    var overloadedTeachers = [];

    primaryTeachers.forEach(function (t) {
      var pinned = pinnedLoadByEmail[norm(t.email)] || 0;
      var cap = Math.max(1, Number(t.maxPeriodsPerWeek) || 22);
      if (pinned > cap) {
        overloadedTeachers.push({ name: t.name || t.email, pinned: pinned, cap: cap });
      }
    });

    Object.keys(requiredBySubject).forEach(function (subjName) {
      var primaryCapable = primaryTeachers.filter(function (t) { return hasSubject(t.primarySubjects, subjName); });
      var secondaryCapable = primaryTeachers.filter(function (t) { return hasSubject(t.secondarySubjects, subjName); });
      var allCapable = primaryCapable.concat(secondaryCapable);
      var roomList = roomsBySubject[subjName] || [];
      var uncovered = roomList.filter(function (rm) {
        var pin = getAssignedTeacherEmail(assignments, subjName, rm);
        if (pin && teacherByNormEmail[norm(pin)]) return false;
        return !allCapable.some(function (t) { return canTeachRoom(t, rm); });
      });
      if (uncovered.length === roomList.length && allCapable.length === 0) {
        missingMajors.push({ subject: subjName, periodsNeeded: requiredBySubject[subjName] });
      } else {
        if (primaryCapable.length === 0 && secondaryCapable.length > 0) {
          helperReliant.push({
            subject: subjName,
            periodsNeeded: requiredBySubject[subjName],
            helpers: secondaryCapable.map(function (t) { return t.name || t.email; })
          });
        }
        if (uncovered.length) {
          missingByRoom.push({ subject: subjName, rooms: uncovered });
        }
      }
    });

    var warnings = [];
    if (lowerPerRoom > 30) {
      warnings.push('จำนวนคาบ ป.ต้น (ป.1–ป.3) = ' + lowerPerRoom + ' คาบ/สัปดาห์ เกินตาราง 5×6 (30 คาบ) — กรุณาลดคาบหรือปิดบางวิชา');
    }
    if (upperPerRoom > 30) {
      warnings.push('จำนวนคาบ ป.ปลาย (ป.4–ป.6) = ' + upperPerRoom + ' คาบ/สัปดาห์ เกินตาราง 5×6 (30 คาบ) — กรุณาลดคาบหรือปิดบางวิชา');
    }
    if (totalRequired > totalCapacity) {
      warnings.push('จำนวนคาบสอนรวมทั้งโรงเรียน (' + totalRequired + ' คาบ) มากกว่าเพดานรวมของครูสายประถม (' + totalCapacity + ' คาบ) แนะนำเพิ่มเพดานคาบหรือเปิดสอนควบในวิชาชุมนุม/ลูกเสือ');
    }
    overloadedTeachers.forEach(function (ov) {
      warnings.push('ครู "' + ov.name + '" ถูกล็อกสอน ' + ov.pinned + ' คาบ/สัปดาห์ เกินเพดานที่ตั้งไว้ (' + ov.cap + ' คาบ)');
    });
    missingMajors.forEach(function (m) {
      warnings.push('ยังไม่มีครูสอนวิชา "' + m.subject + '" (' + m.periodsNeeded + ' คาบ/สัปดาห์) — กรุณากำหนดครูในตารางมอบหมายหรือวิชาเอก');
    });
    missingByRoom.forEach(function (mr) {
      warnings.push('วิชา "' + mr.subject + '" ยังไม่มีครูที่รับผิดชอบชั้น ' + mr.rooms.join(', ') + ' — เลือกครูในตารางมอบหมายด้านล่างได้ทันที');
    });
    helperReliant.forEach(function (h) {
      warnings.push('วิชา "' + h.subject + '" ไม่มีครูตรงเอก ระบบจะใช้ครูสอนเสริม (' + h.helpers.join(', ') + ') ช่วยสอน');
    });

    return {
      ok: missingMajors.length === 0 && missingByRoom.length === 0 && overloadedTeachers.length === 0 && totalRequired <= totalCapacity && lowerPerRoom <= 30 && upperPerRoom <= 30,
      lowerPerRoom: lowerPerRoom,
      upperPerRoom: upperPerRoom,
      periodsPerRoom: periodsPerRoom,
      totalRequired: totalRequired,
      totalCapacity: totalCapacity,
      pinnedLoadByEmail: pinnedLoadByEmail,
      overloadedTeachers: overloadedTeachers,
      missingMajors: missingMajors,
      missingByRoom: missingByRoom,
      helperReliant: helperReliant,
      warnings: warnings
    };
  }

  function generateTimetable(config) {
    var academicYear = String((config && config.academicYear) || '2569');
    var term = String((config && config.term) || '2');
    var teachers = ((config && config.teachers) || []).map(function (t) {
      return {
        email: String(t.email || '').trim(),
        name: String(t.name || t.email || '').trim(),
        homeroom: String(t.homeroom || '').trim(),
        primarySubjects: listFrom(t.primarySubjects),
        secondarySubjects: listFrom(t.secondarySubjects),
        allowedRooms: listFrom(t.allowedRooms),
        dutySlots: listFrom(t.dutySlots),
        maxPeriodsPerWeek: Math.max(1, Number(t.maxPeriodsPerWeek) || 22)
      };
    }).filter(function (t) { return t.email; });

    var rooms = (config && config.rooms) || DEFAULT_ROOMS;
    var subjects = getActiveSubjects((config && config.subjects) || DEFAULT_SUBJECTS, term);
    var assignments = (config && config.teacherAssignments) || {};
    var mergedDutyBlocks = ((config && config.dutyBlocks) || []).slice();
    teachers.forEach(function (t) {
      (t.dutySlots || []).forEach(function (ds) {
        var parts = String(ds).split('|');
        if (parts.length === 2) {
          mergedDutyBlocks.push({ teacher_email: t.email, day_of_week: Number(parts[0]), slot_code: String(parts[1]).toUpperCase() });
        }
      });
    });
    var dutySet = buildDutySet(mergedDutyBlocks);

    var entries = [];
    var unplaced = [];
    var roomSlotUsed = {};      // room|day|slot -> entry
    var teacherSlotUsed = {};   // email|day|slot -> { subject, allowCombined }
    var teacherLoad = {};       // email -> count
    var teacherDayLoad = {};    // email|day -> count
    var roomDaySubject = {};    // room|day|subject -> count
    var stats = { placedCount: 0, totalRequested: 0, primaryMatches: 0, secondaryMatches: 0, fallbackMatches: 0, windowMatches: 0 };

    function markPlaced(entry, tier, windowMatched) {
      entries.push(entry);
      roomSlotUsed[entry.classroom + '|' + entry.day_of_week + '|' + entry.slot_code] = entry;
      var tKey = norm(entry.teacher_email) + '|' + entry.day_of_week + '|' + entry.slot_code;
      teacherSlotUsed[tKey] = { subject: entry.subject_name, allowCombined: !!entry._allowCombined };
      teacherLoad[norm(entry.teacher_email)] = (teacherLoad[norm(entry.teacher_email)] || 0) + 1;
      var tdKey = norm(entry.teacher_email) + '|' + entry.day_of_week;
      teacherDayLoad[tdKey] = (teacherDayLoad[tdKey] || 0) + 1;
      var rdsKey = entry.classroom + '|' + entry.day_of_week + '|' + norm(entry.subject_name);
      roomDaySubject[rdsKey] = (roomDaySubject[rdsKey] || 0) + 1;
      stats.placedCount++;
      if (tier === 'primary') stats.primaryMatches++;
      else if (tier === 'secondary') stats.secondaryMatches++;
      else stats.fallbackMatches++;
      if (windowMatched) stats.windowMatches++;
    }

    // 1. Kindergarten fixed homeroom (อ.1-อ.3: AM & PM)
    rooms.filter(function (r) { return r.mode === 'homeroom_only' || r.level === 'kindergarten'; }).forEach(function (room) {
      var hrTeacher = teachers.find(function (t) { return t.homeroom === room.classroom; });
      if (!hrTeacher) return;
      DAYS.forEach(function (day) {
        KG_SLOTS.forEach(function (slot) {
          stats.totalRequested++;
          if (isDutyBlocked(dutySet, hrTeacher.email, day, slot)) {
            unplaced.push({ classroom: room.classroom, subject: 'กิจกรรมอนุบาล', reason: 'ครูประจำชั้นติดเวรครัว (' + DAY_NAMES[day] + ' ' + slot + ')' });
            return;
          }
          markPlaced({
            academic_year: academicYear,
            term: term,
            level: 'kindergarten',
            day_of_week: day,
            slot_code: slot,
            classroom: room.classroom,
            subject_name: slot === 'AM' ? 'กิจกรรมเสริมประสบการณ์ (เช้า)' : 'กิจกรรมสร้างสรรค์ (บ่าย)',
            teacher_email: hrTeacher.email
          }, 'primary', true);
        });
      });
    });

    // 2. Build primary placement tasks (homeroom_core first, then scarce/morning subjects)
    var primaryRooms = rooms.filter(function (r) { return r.level === 'primary' && r.mode !== 'homeroom_only'; });
    var primaryTeachers = teachers.filter(function (t) { return !t.homeroom.startsWith('อ.'); });
    var tasks = [];

    primaryRooms.forEach(function (room) {
      var coreList = listFrom(room.coreSubjects);
      subjects.forEach(function (subj) {
        var count = periodsForRoom(subj, room.classroom, term);
        if (!count) return;
        var isHomeroomCore = room.mode === 'homeroom_core' && hasSubject(coreList, subj.name);
        var pinnedEmail = getAssignedTeacherEmail(assignments, subj.name, room.classroom);
        for (var i = 0; i < count; i++) {
          tasks.push({
            classroom: room.classroom,
            mode: room.mode,
            subject: subj.name,
            preferWindow: subj.preferWindow || 'any',
            allowCombined: !!subj.allowCombined,
            isHomeroomCore: isHomeroomCore,
            pinnedEmail: pinnedEmail,
            priority: (pinnedEmail ? 200 : 0) + (isHomeroomCore ? 100 : 0) + (subj.preferWindow === 'morning' ? 30 : subj.preferWindow === 'afternoon' ? 15 : 10)
          });
        }
      });
    });

    // Sort hardest / highest-priority tasks first (MRV-inspired)
    tasks.sort(function (a, b) {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.classroom.localeCompare(b.classroom, 'th');
    });

    tasks.forEach(function (task) {
      stats.totalRequested++;
      var hrTeacher = primaryTeachers.find(function (t) { return t.homeroom === task.classroom; });

      // Candidate teachers ordered by tier (explicit Subject x Room pin takes absolute precedence)
      var candidates = [];
      var pinnedTeacher = task.pinnedEmail
        ? primaryTeachers.find(function (t) { return norm(t.email) === norm(task.pinnedEmail); })
        : null;
      if (pinnedTeacher) {
        candidates.push({ teacher: pinnedTeacher, tier: 'primary', bonus: 80 });
      } else {
        if (task.isHomeroomCore && hrTeacher && canTeachRoom(hrTeacher, task.classroom)) {
          candidates.push({ teacher: hrTeacher, tier: 'primary', bonus: 50 });
        }
        primaryTeachers.forEach(function (t) {
          if (!canTeachRoom(t, task.classroom)) return;
          if (task.isHomeroomCore && hrTeacher && norm(t.email) === norm(hrTeacher.email)) return;
          if (hasSubject(t.primarySubjects, task.subject)) {
            candidates.push({ teacher: t, tier: 'primary', bonus: 35 });
          } else if (hasSubject(t.secondarySubjects, task.subject)) {
            candidates.push({ teacher: t, tier: 'secondary', bonus: 18 });
          }
        });
        // Fallback: if no primary/secondary configured, allow any primary teacher allowed for this room
        if (candidates.length === 0) {
          primaryTeachers.forEach(function (t) {
            if (!canTeachRoom(t, task.classroom)) return;
            candidates.push({ teacher: t, tier: 'fallback', bonus: 5 });
          });
        }
      }

      var best = null;
      for (var dIdx = 0; dIdx < DAYS.length; dIdx++) {
        var day = DAYS[dIdx];
        for (var sIdx = 0; sIdx < PRIMARY_SLOTS.length; sIdx++) {
          var slot = PRIMARY_SLOTS[sIdx];
          if (roomSlotUsed[task.classroom + '|' + day + '|' + slot]) continue;

          var inPreferredWindow =
            task.preferWindow === 'any' ||
            (task.preferWindow === 'morning' && MORNING_SLOTS.indexOf(slot) !== -1) ||
            (task.preferWindow === 'afternoon' && AFTERNOON_SLOTS.indexOf(slot) !== -1);

          var sameDaySubjCount = roomDaySubject[task.classroom + '|' + day + '|' + norm(task.subject)] || 0;

          for (var cIdx = 0; cIdx < candidates.length; cIdx++) {
            var cand = candidates[cIdx];
            var t = cand.teacher;
            var tEmailNorm = norm(t.email);
            if (isDutyBlocked(dutySet, t.email, day, slot)) continue;

            var existingTeacherSlot = teacherSlotUsed[tEmailNorm + '|' + day + '|' + slot];
            if (existingTeacherSlot) {
              // Only allow combined teaching when both slots explicitly allowCombined & same subject
              if (!(task.allowCombined && existingTeacherSlot.allowCombined && norm(existingTeacherSlot.subject) === norm(task.subject))) {
                continue;
              }
            }

            var currentLoad = teacherLoad[tEmailNorm] || 0;
            if (!existingTeacherSlot && currentLoad >= t.maxPeriodsPerWeek) continue;

            var dayLoad = teacherDayLoad[tEmailNorm + '|' + day] || 0;
            var score = cand.bonus;
            if (inPreferredWindow) score += 24;
            if (sameDaySubjCount === 0) score += 16;
            else score -= sameDaySubjCount * 18;
            if (existingTeacherSlot && task.allowCombined) score += 12; // Encourage clean combined slot
            score -= currentLoad * 1.2;
            score -= dayLoad * 3.5;

            if (!best || score > best.score) {
              best = { day: day, slot: slot, teacher: t, tier: cand.tier, windowMatched: inPreferredWindow, score: score };
            }
          }
        }
      }

      if (best) {
        markPlaced({
          academic_year: academicYear,
          term: term,
          level: 'primary',
          day_of_week: best.day,
          slot_code: best.slot,
          classroom: task.classroom,
          subject_name: task.subject,
          teacher_email: best.teacher.email,
          _allowCombined: task.allowCombined
        }, best.tier, best.windowMatched);
      } else {
        unplaced.push({
          classroom: task.classroom,
          subject: task.subject,
          reason: 'ไม่มีครูว่างหรือเกินเพดานคาบ/สัปดาห์'
        });
      }
    });

    // Strip private helper property before returning
    var cleanEntries = entries.map(function (e) {
      return {
        academic_year: e.academic_year,
        term: e.term,
        level: e.level,
        day_of_week: e.day_of_week,
        slot_code: e.slot_code,
        classroom: e.classroom,
        subject_name: e.subject_name,
        teacher_email: e.teacher_email
      };
    });

    return { entries: cleanEntries, unplaced: unplaced, stats: stats };
  }

  function rankSubstitutes(opts) {
    var absentSet = {};
    (opts.absentEmails || [opts.absentEmail]).forEach(function (em) {
      if (em) absentSet[norm(em)] = true;
    });
    var day = Number(opts.dayOfWeek);
    var slot = String(opts.slotCode || '').toUpperCase();
    var classroom = String(opts.classroom || '').trim();
    var subjectName = String(opts.subjectName || '').trim();
    var teachers = opts.teachers || [];
    var timetable = opts.timetable || [];
    var dutySet = buildDutySet(opts.dutyBlocks || []);
    var existingSubs = opts.existingSubs || [];

    var busyAtSlot = {};
    var periodsToday = {};
    timetable.forEach(function (e) {
      if (Number(e.day_of_week) !== day) return;
      var em = norm(e.teacher_email);
      periodsToday[em] = (periodsToday[em] || 0) + 1;
      if (String(e.slot_code || '').toUpperCase() === slot) busyAtSlot[em] = true;
    });

    var subCountToday = {};
    existingSubs.forEach(function (s) {
      var em = norm(s.substitute_email || s.teacher_email);
      if (!em) return;
      subCountToday[em] = (subCountToday[em] || 0) + 1;
      if (String(s.slot_code || '').toUpperCase() === slot) busyAtSlot[em] = true;
    });

    var ranked = [];
    teachers.forEach(function (t) {
      var em = norm(t.email);
      if (!em || absentSet[em] || busyAtSlot[em] || isDutyBlocked(dutySet, t.email, day, slot)) return;
      var score = 0;
      var badges = [];
      if (t.homeroom && t.homeroom === classroom) {
        score += 40;
        badges.push('★ ประจำชั้น ' + classroom);
      }
      if (hasSubject(t.primarySubjects, subjectName)) {
        score += 35;
        badges.push('★ เอกตรง');
      } else if (hasSubject(t.secondarySubjects, subjectName)) {
        score += 20;
        badges.push('สอนเสริมได้');
      }
      var subs = subCountToday[em] || 0;
      var load = periodsToday[em] || 0;
      score -= subs * 8;
      score -= load * 3;
      if (badges.length === 0) badges.push('ว่าง');

      ranked.push({
        email: t.email,
        name: t.name || t.email,
        score: score,
        subsToday: subs,
        periodsToday: load,
        reason: badges.join(' · ')
      });
    });

    ranked.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name, 'th');
    });
    return ranked;
  }

  function buildAvailabilityMatrix(opts) {
    var day = Number(opts.dayOfWeek) || 1;
    var teachers = opts.teachers || [];
    var timetable = opts.timetable || [];
    var absentSet = {};
    (opts.absentEmails || []).forEach(function (em) { if (em) absentSet[norm(em)] = true; });
    var dutySet = buildDutySet(opts.dutyBlocks || []);
    var subByTeacherSlot = {};
    (opts.assignments || []).forEach(function (a) {
      if (a.substitute_email && a.slot_code) {
        subByTeacherSlot[norm(a.substitute_email) + '|' + String(a.slot_code).toUpperCase()] = a.classroom || 'แทน';
      }
    });

    var teachMap = {};
    timetable.forEach(function (e) {
      if (Number(e.day_of_week) !== day) return;
      var key = norm(e.teacher_email) + '|' + String(e.slot_code || '').toUpperCase();
      teachMap[key] = teachMap[key] ? teachMap[key] + ',' + e.classroom : (e.classroom || 'สอน');
    });

    return teachers.map(function (t) {
      var em = norm(t.email);
      var isAbsent = !!absentSet[em];
      var cells = PRIMARY_SLOTS.map(function (slot) {
        if (isAbsent) return { slot: slot, state: 'absent', label: 'ลา' };
        if (isDutyBlocked(dutySet, t.email, day, slot)) return { slot: slot, state: 'duty', label: 'เวรครัว' };
        var subRoom = subByTeacherSlot[em + '|' + slot];
        if (subRoom) return { slot: slot, state: 'sub', label: 'แทน ' + subRoom };
        var room = teachMap[em + '|' + slot];
        if (room) return { slot: slot, state: 'busy', label: room };
        return { slot: slot, state: 'free', label: 'ว่าง' };
      });
      return { email: t.email, name: t.name || t.email, homeroom: t.homeroom || '', cells: cells };
    });
  }

  var api = {
    DAYS: DAYS,
    DAY_NAMES: DAY_NAMES,
    PRIMARY_SLOTS: PRIMARY_SLOTS,
    KG_SLOTS: KG_SLOTS,
    DEFAULT_SUBJECTS: DEFAULT_SUBJECTS,
    DEFAULT_ROOMS: DEFAULT_ROOMS,
    isLowerPrimary: isLowerPrimary,
    periodsForRoom: periodsForRoom,
    canTeachRoom: canTeachRoom,
    getActiveSubjects: getActiveSubjects,
    autoSuggestAssignments: autoSuggestAssignments,
    isNonTeachingStaff: isNonTeachingStaff,
    mapStaffGroupToSubjects: mapStaffGroupToSubjects,
    analyzeCapacity: analyzeCapacity,
    generateTimetable: generateTimetable,
    rankSubstitutes: rankSubstitutes,
    buildAvailabilityMatrix: buildAvailabilityMatrix
  };

  global.AcademicScheduler = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
