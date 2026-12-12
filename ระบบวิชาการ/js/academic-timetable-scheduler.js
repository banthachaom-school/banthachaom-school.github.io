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
    { name: 'ลูกเสือ–เนตรนารี', group: 'กิจกรรมพัฒนาผู้เรียน', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'afternoon', allowCombined: true, fixedSlot: '4|P6', enabled: true },
    { name: 'ชุมนุม/ลดเวลาเรียน', group: 'กิจกรรมพัฒนาผู้เรียน', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'afternoon', allowCombined: true, fixedSlot: '', enabled: true },
    { name: 'กิจกรรมเข้าสี / สวดมนต์', group: 'กิจกรรมพัฒนาผู้เรียน', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'afternoon', allowCombined: true, fixedSlot: '5|P6', enabled: true },
    { name: 'หน้าที่พลเมือง', group: 'สังคมศึกษาฯ', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'any', allowCombined: false, fixedSlot: '', enabled: true },
    { name: 'ภาษาต่างประเทศเพิ่มเติม', group: 'ภาษาต่างประเทศ', lowerPeriods: 1, upperPeriods: 1, periodsPerWeek: 1, termScope: 'both', preferWindow: 'any', allowCombined: false, fixedSlot: '', enabled: true }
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
    } else if (lowerPerRoom < 30) {
      warnings.push('จำนวนคาบ ป.ต้น (ป.1–ป.3) = ' + lowerPerRoom + '/30 คาบ (จะเหลือคาบว่าง ' + (30 - lowerPerRoom) + ' คาบที่คาบสุดท้าย — เพิ่มคาบให้ครบ 30 ได้)');
    }
    if (upperPerRoom > 30) {
      warnings.push('จำนวนคาบ ป.ปลาย (ป.4–ป.6) = ' + upperPerRoom + ' คาบ/สัปดาห์ เกินตาราง 5×6 (30 คาบ) — กรุณาลดคาบหรือปิดบางวิชา');
    } else if (upperPerRoom < 30) {
      warnings.push('จำนวนคาบ ป.ปลาย (ป.4–ป.6) = ' + upperPerRoom + '/30 คาบ (จะเหลือคาบว่าง ' + (30 - upperPerRoom) + ' คาบที่คาบสุดท้าย — เพิ่มคาบให้ครบ 30 ได้)');
    }
    if (totalRequired > totalCapacity) {
      warnings.push('จำนวนคาบสอนรวมทั้งโรงเรียน (' + totalRequired + ' คาบ) มากกว่าเพดานรวมของครูสายประถม (' + totalCapacity + ' คาบ) แนะนำเพิ่มเพดานคาบหรือเปิดสอนควบในวิชาชุมนุม/ลูกเสือ');
    }
    // Pigeonhole check: when teachers <= rooms, each slot where a teacher is on kitchen duty needs a combined subject
    if (primaryTeachers.length > 0 && primaryTeachers.length <= primaryRooms.length && lowerPerRoom === 30 && upperPerRoom === 30) {
      var dutySlotSet = {};
      primaryTeachers.forEach(function (t) {
        listFrom(t.dutySlots).forEach(function (ds) { dutySlotSet[String(ds).toUpperCase()] = true; });
      });
      var uniqueDutySlots = Object.keys(dutySlotSet).length;
      var combinedSlots = subjects.filter(function (s) { return s.allowCombined; })
        .reduce(function (sum, s) { return sum + periodsForRoom(s, 'ป.1', term); }, 0);
      if (uniqueDutySlots > combinedSlots) {
        warnings.push('มีคาบติดเวรอาหาร ' + uniqueDutySlots + ' ช่วงเวลา แต่มีครูสายประถม ' + primaryTeachers.length + ' คน สำหรับ ' + primaryRooms.length + ' ห้อง (มีวิชาสอนควบแค่ ' + combinedSlots + ' คาบ) — แนะนำติ๊ก "ควบ" เพิ่มอีก ' + (uniqueDutySlots - combinedSlots) + ' คาบ หรือลดคาบเรียนลงจาก 30 คาบ');
      }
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
        maxPeriodsPerWeek: Math.max(1, Number(t.maxPeriodsPerWeek) || 28)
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
    var dutyCountByDaySlot = {};
    mergedDutyBlocks.forEach(function (d) {
      var k = Number(d.day_of_week) + '|' + String(d.slot_code || '').toUpperCase();
      dutyCountByDaySlot[k] = (dutyCountByDaySlot[k] || 0) + 1;
    });

    var primaryRooms = rooms.filter(function (r) { return r.level === 'primary' && r.mode !== 'homeroom_only'; });
    var primaryTeachers = teachers.filter(function (t) { return !t.homeroom.startsWith('อ.'); });
    var teacherByEmail = {};
    primaryTeachers.forEach(function (t) { teacherByEmail[norm(t.email)] = t; });

    function buildCandidatesForTask(task) {
      var hrTeacher = primaryTeachers.find(function (t) { return t.homeroom === task.classroom; });
      var candidates = [];
      var pinnedTeacher = task.pinnedEmail ? teacherByEmail[norm(task.pinnedEmail)] : null;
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
        if (candidates.length === 0) {
          primaryTeachers.forEach(function (t) {
            if (!canTeachRoom(t, task.classroom)) return;
            candidates.push({ teacher: t, tier: 'fallback', bonus: 5 });
          });
        }
      }
      return candidates;
    }

    var baseTasks = [];
    primaryRooms.forEach(function (room) {
      var coreList = listFrom(room.coreSubjects);
      subjects.forEach(function (subj) {
        var count = periodsForRoom(subj, room.classroom, term);
        if (!count) return;
        var isHomeroomCore = room.mode === 'homeroom_core' && hasSubject(coreList, subj.name);
        var pinnedEmail = getAssignedTeacherEmail(assignments, subj.name, room.classroom);
        var fixedSlot = String(subj.fixedSlot || '').trim();
        for (var i = 0; i < count; i++) {
          var task = {
            classroom: room.classroom,
            mode: room.mode,
            subject: subj.name,
            preferWindow: subj.preferWindow || 'any',
            allowCombined: !!subj.allowCombined,
            fixedSlot: i === 0 ? fixedSlot : '',
            isHomeroomCore: isHomeroomCore,
            pinnedEmail: pinnedEmail,
            periodIndex: i
          };
          task.candidates = buildCandidatesForTask(task);
          // For school-wide fixed combined activities (e.g. ลูกเสือ/เข้าสี/สวดมนต์), allow any primary teacher as fallback supervisor
          if (task.fixedSlot && task.allowCombined && task.candidates.length < primaryTeachers.length) {
            var seenC = {};
            task.candidates.forEach(function (c) { seenC[norm(c.teacher.email)] = true; });
            primaryTeachers.forEach(function (t) {
              if (!seenC[norm(t.email)]) task.candidates.push({ teacher: t, tier: 'secondary', bonus: 10 });
            });
          }
          // True MRV priority: fixed school-wide slots FIRST (+700), then combined activities (+500),
          // then fewest eligible teachers (MRV), then pinned/core, then morning subjects
          task.priority =
            (task.fixedSlot ? 700 : 0) +
            (task.allowCombined ? 500 : 0) +
            (task.candidates.length === 1 ? 300 : task.candidates.length === 2 ? 180 : 0) +
            (pinnedEmail ? 120 : 0) +
            (isHomeroomCore ? 90 : 0) +
            (subj.preferWindow === 'morning' ? 25 : subj.preferWindow === 'afternoon' ? 12 : 5);
          baseTasks.push(task);
        }
      });
    });

    function runAttempt(seed) {
      var entries = [];
      var unplaced = [];
      var roomSlotUsed = {};      // room|day|slot -> entry
      var teacherSlotEntries = {}; // email|day|slot -> [entry, ...]
      var teacherLoad = {};       // email -> distinct time slots count
      var teacherDayLoad = {};    // email|day -> distinct time slots count
      var roomDaySubject = {};    // room|day|subject -> count
      var stats = { placedCount: 0, totalRequested: 0, primaryMatches: 0, secondaryMatches: 0, fallbackMatches: 0, windowMatches: 0 };

      function addEntry(entry, tier, windowMatched) {
        entry._tier = tier;
        entry._windowMatched = !!windowMatched;
        entries.push(entry);
        roomSlotUsed[entry.classroom + '|' + entry.day_of_week + '|' + entry.slot_code] = entry;
        var tNorm = norm(entry.teacher_email);
        var tKey = tNorm + '|' + entry.day_of_week + '|' + entry.slot_code;
        if (!teacherSlotEntries[tKey]) teacherSlotEntries[tKey] = [];
        var wasEmpty = teacherSlotEntries[tKey].length === 0;
        teacherSlotEntries[tKey].push(entry);
        // Combined slots in same day+slot count as 1 teaching period for the teacher!
        if (wasEmpty) {
          teacherLoad[tNorm] = (teacherLoad[tNorm] || 0) + 1;
          var tdKey = tNorm + '|' + entry.day_of_week;
          teacherDayLoad[tdKey] = (teacherDayLoad[tdKey] || 0) + 1;
        }
        var rdsKey = entry.classroom + '|' + entry.day_of_week + '|' + norm(entry.subject_name);
        roomDaySubject[rdsKey] = (roomDaySubject[rdsKey] || 0) + 1;
        stats.placedCount++;
        if (tier === 'primary') stats.primaryMatches++;
        else if (tier === 'secondary') stats.secondaryMatches++;
        else stats.fallbackMatches++;
        if (windowMatched) stats.windowMatches++;
      }

      function removeEntry(entry) {
        var idx = entries.indexOf(entry);
        if (idx !== -1) entries.splice(idx, 1);
        delete roomSlotUsed[entry.classroom + '|' + entry.day_of_week + '|' + entry.slot_code];
        var tNorm = norm(entry.teacher_email);
        var tKey = tNorm + '|' + entry.day_of_week + '|' + entry.slot_code;
        var arr = teacherSlotEntries[tKey];
        if (arr) {
          var eIdx = arr.indexOf(entry);
          if (eIdx !== -1) arr.splice(eIdx, 1);
          if (arr.length === 0) {
            delete teacherSlotEntries[tKey];
            teacherLoad[tNorm] = Math.max(0, (teacherLoad[tNorm] || 1) - 1);
            var tdKey = tNorm + '|' + entry.day_of_week;
            teacherDayLoad[tdKey] = Math.max(0, (teacherDayLoad[tdKey] || 1) - 1);
          }
        }
        var rdsKey = entry.classroom + '|' + entry.day_of_week + '|' + norm(entry.subject_name);
        if (roomDaySubject[rdsKey]) roomDaySubject[rdsKey]--;
        stats.placedCount--;
        if (entry._tier === 'primary') stats.primaryMatches--;
        else if (entry._tier === 'secondary') stats.secondaryMatches--;
        else stats.fallbackMatches--;
        if (entry._windowMatched) stats.windowMatches--;
      }

      // 1. Kindergarten fixed homeroom (อ.1-อ.3: AM & PM)
      rooms.filter(function (r) { return r.mode === 'homeroom_only' || r.level === 'kindergarten'; }).forEach(function (room) {
        var hrTeacher = teachers.find(function (t) { return t.homeroom === room.classroom; });
        if (!hrTeacher) return;
        DAYS.forEach(function (day) {
          KG_SLOTS.forEach(function (slot) {
            stats.totalRequested++;
            if (isDutyBlocked(dutySet, hrTeacher.email, day, slot)) {
              unplaced.push({ classroom: room.classroom, subject: 'กิจกรรมอนุบาล', reason: 'ครูประจำชั้นติดเวรอาหารกลางวัน (' + DAY_NAMES[day] + ' ' + slot + ')' });
              return;
            }
            addEntry({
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

      // Deterministic seed-based tie-breaking for Multi-Restart
      var tasks = baseTasks.map(function (t, i) {
        var jitter = seed === 0 ? 0 : (((i * 2654435761 + seed * 1013904223) >>> 0) % 17);
        return { task: t, sortKey: t.priority + jitter };
      });
      tasks.sort(function (a, b) {
        if (b.sortKey !== a.sortKey) return b.sortKey - a.sortKey;
        return a.task.classroom.localeCompare(b.task.classroom, 'th');
      });

      function findBestDirect(task) {
        var best = null;
        var fixedDay = null, fixedCode = null;
        if (task.fixedSlot) {
          var fp = String(task.fixedSlot).split('|');
          if (fp.length === 2) { fixedDay = Number(fp[0]); fixedCode = String(fp[1]).toUpperCase(); }
        }
        var dayList = fixedDay ? [fixedDay] : DAYS;
        var slotList = fixedCode ? [fixedCode] : PRIMARY_SLOTS;

        for (var dIdx = 0; dIdx < dayList.length; dIdx++) {
          var day = fixedDay ? dayList[dIdx] : dayList[(dIdx + seed) % dayList.length];
          for (var sIdx = 0; sIdx < slotList.length; sIdx++) {
            var slot = slotList[sIdx];
            if (roomSlotUsed[task.classroom + '|' + day + '|' + slot]) continue;

            var inPreferredWindow =
              Boolean(fixedCode) ||
              task.preferWindow === 'any' ||
              (task.preferWindow === 'morning' && MORNING_SLOTS.indexOf(slot) !== -1) ||
              (task.preferWindow === 'afternoon' && AFTERNOON_SLOTS.indexOf(slot) !== -1);
            var sameDaySubjCount = roomDaySubject[task.classroom + '|' + day + '|' + norm(task.subject)] || 0;
            // Compact slot bias: fill P1..P5 before P6 so any remaining free periods land at the end of the day (no mid-day gaps!)
            var slotOrderBonus = (5 - PRIMARY_SLOTS.indexOf(slot)) * 1.5;

            for (var cIdx = 0; cIdx < task.candidates.length; cIdx++) {
              var cand = task.candidates[cIdx];
              var t = cand.teacher;
              var tEmailNorm = norm(t.email);
              if (isDutyBlocked(dutySet, t.email, day, slot)) continue;

              var existingArr = teacherSlotEntries[tEmailNorm + '|' + day + '|' + slot];
              var existingFirst = existingArr && existingArr.length ? existingArr[0] : null;
              if (existingFirst) {
                if (!(task.allowCombined && existingFirst._allowCombined && norm(existingFirst.subject_name) === norm(task.subject))) {
                  continue;
                }
              }

              var currentLoad = teacherLoad[tEmailNorm] || 0;
              if (!existingFirst && currentLoad >= t.maxPeriodsPerWeek) continue;

              var dayLoad = teacherDayLoad[tEmailNorm + '|' + day] || 0;
              var score = cand.bonus + slotOrderBonus;
              if (inPreferredWindow) score += 22;
              if (sameDaySubjCount === 0) score += 16;
              else score -= sameDaySubjCount * 18;
              if (existingFirst && task.allowCombined) score += 250; // Strongly stack combined Scout/Club across all rooms in 1 slot!
              // Pigeonhole optimization: prefer placing non-fixed combined subjects on slots where a teacher has kitchen duty!
              if (!fixedCode && task.allowCombined && dutyCountByDaySlot[day + '|' + slot]) score += 140;
              score -= currentLoad * 1.1;
              score -= dayLoad * 3.0;

              if (!best || score > best.score) {
                best = { day: day, slot: slot, teacher: t, tier: cand.tier, windowMatched: inPreferredWindow, score: score };
              }
            }
          }
        }
        return best;
      }

      // 1-Step Swap Repair: relocate either a blocking teacher entry OR a blocking room entry
      function trySwapRepair(task, allowFallbackAlt) {
        for (var cIdx = 0; cIdx < task.candidates.length; cIdx++) {
          var cand = task.candidates[cIdx];
          var t = cand.teacher;
          var tNorm = norm(t.email);
          var currentLoad = teacherLoad[tNorm] || 0;
          if (currentLoad >= t.maxPeriodsPerWeek) continue;

          // Strategy A: Find a free slot (d1, s1) in task.classroom where cand.teacher is blocked by 1 movable entry B
          for (var d1Idx = 0; d1Idx < DAYS.length; d1Idx++) {
            var d1 = DAYS[d1Idx];
            for (var s1Idx = 0; s1Idx < PRIMARY_SLOTS.length; s1Idx++) {
              var s1 = PRIMARY_SLOTS[s1Idx];
              if (roomSlotUsed[task.classroom + '|' + d1 + '|' + s1]) continue;
              if (isDutyBlocked(dutySet, t.email, d1, s1)) continue;
              var arr = teacherSlotEntries[tNorm + '|' + d1 + '|' + s1];
              if (!arr || arr.length !== 1) continue;
              var blocker = arr[0];
              if (blocker.level !== 'primary' || blocker._allowCombined || blocker._fixedSlot) continue;

              // Can blocker move to another free (d2, s2) for both blocker.classroom and t?
              for (var d2Idx = 0; d2Idx < DAYS.length; d2Idx++) {
                var d2 = DAYS[d2Idx];
                for (var s2Idx = 0; s2Idx < PRIMARY_SLOTS.length; s2Idx++) {
                  var s2 = PRIMARY_SLOTS[s2Idx];
                  if (d2 === d1 && s2 === s1) continue;
                  if (roomSlotUsed[blocker.classroom + '|' + d2 + '|' + s2]) continue;
                  if (isDutyBlocked(dutySet, t.email, d2, s2)) continue;
                  if (teacherSlotEntries[tNorm + '|' + d2 + '|' + s2]) continue;

                  // Execute atomic relocate of blocker -> (d2, s2), then place task -> (d1, s1)
                  var bTier = blocker._tier;
                  removeEntry(blocker);
                  blocker.day_of_week = d2;
                  blocker.slot_code = s2;
                  addEntry(blocker, bTier, blocker._windowMatched);
                  addEntry({
                    academic_year: academicYear,
                    term: term,
                    level: 'primary',
                    day_of_week: d1,
                    slot_code: s1,
                    classroom: task.classroom,
                    subject_name: task.subject,
                    teacher_email: t.email,
                    _allowCombined: task.allowCombined
                  }, cand.tier, task.preferWindow === 'any');
                  return true;
                }
              }
            }
          }

          // Strategy B: Find a slot (d1, s1) where cand.teacher IS free, occupied in task.classroom by movable entry R
          for (var d3Idx = 0; d3Idx < DAYS.length; d3Idx++) {
            var d3 = DAYS[d3Idx];
            for (var s3Idx = 0; s3Idx < PRIMARY_SLOTS.length; s3Idx++) {
              var s3 = PRIMARY_SLOTS[s3Idx];
              if (isDutyBlocked(dutySet, t.email, d3, s3)) continue;
              if (teacherSlotEntries[tNorm + '|' + d3 + '|' + s3]) continue;
              var roomBlocker = roomSlotUsed[task.classroom + '|' + d3 + '|' + s3];
              if (!roomBlocker || roomBlocker.level !== 'primary' || roomBlocker._allowCombined || roomBlocker._fixedSlot) continue;
              var rbNorm = norm(roomBlocker.teacher_email);

              // Can roomBlocker move to a free slot (d4, s4) of task.classroom where roomBlocker's teacher is free?
              for (var d4Idx = 0; d4Idx < DAYS.length; d4Idx++) {
                var d4 = DAYS[d4Idx];
                for (var s4Idx = 0; s4Idx < PRIMARY_SLOTS.length; s4Idx++) {
                  var s4 = PRIMARY_SLOTS[s4Idx];
                  if (roomSlotUsed[task.classroom + '|' + d4 + '|' + s4]) continue;
                  if (isDutyBlocked(dutySet, roomBlocker.teacher_email, d4, s4)) continue;
                  if (teacherSlotEntries[rbNorm + '|' + d4 + '|' + s4]) continue;

                  var rTier = roomBlocker._tier;
                  removeEntry(roomBlocker);
                  roomBlocker.day_of_week = d4;
                  roomBlocker.slot_code = s4;
                  addEntry(roomBlocker, rTier, roomBlocker._windowMatched);
                  addEntry({
                    academic_year: academicYear,
                    term: term,
                    level: 'primary',
                    day_of_week: d3,
                    slot_code: s3,
                    classroom: task.classroom,
                    subject_name: task.subject,
                    teacher_email: t.email,
                    _allowCombined: task.allowCombined
                  }, cand.tier, task.preferWindow === 'any');
                  return true;
                }
              }
            }
          }
        }

        // Strategy C: Teacher Handoff (if a candidate teacher is at max load, hand off one of their unpinned entries to another free under-cap teacher)
        for (var hcIdx = 0; hcIdx < task.candidates.length; hcIdx++) {
          var hCand = task.candidates[hcIdx];
          var ht = hCand.teacher;
          var htNorm = norm(ht.email);
          for (var eIdx = 0; eIdx < entries.length; eIdx++) {
            var existing = entries[eIdx];
            if (existing.level !== 'primary' || existing._allowCombined) continue;
            if (norm(existing.teacher_email) !== htNorm) continue;
            if (getAssignedTeacherEmail(assignments, existing.subject_name, existing.classroom)) continue;
            // Find an alternative teacher who can teach `existing` at (existing.day, existing.slot)
            for (var altIdx = 0; altIdx < primaryTeachers.length; altIdx++) {
              var alt = primaryTeachers[altIdx];
              var altNorm = norm(alt.email);
              if (altNorm === htNorm) continue;
              if (!canTeachRoom(alt, existing.classroom)) continue;
              if ((teacherLoad[altNorm] || 0) >= alt.maxPeriodsPerWeek) continue;
              if (isDutyBlocked(dutySet, alt.email, existing.day_of_week, existing.slot_code)) continue;
              if (teacherSlotEntries[altNorm + '|' + existing.day_of_week + '|' + existing.slot_code]) continue;
              var altMatches = allowFallbackAlt || hasSubject(alt.primarySubjects, existing.subject_name) || hasSubject(alt.secondarySubjects, existing.subject_name);
              if (!altMatches) continue;

              // Hand off `existing` from ht -> alt!
              var origTier = existing._tier;
              removeEntry(existing);
              existing.teacher_email = alt.email;
              addEntry(existing, hasSubject(alt.primarySubjects, existing.subject_name) ? 'primary' : 'secondary', existing._windowMatched);

              // Now try placing `task` directly!
              var directAfter = findBestDirect(task);
              if (directAfter) {
                addEntry({
                  academic_year: academicYear,
                  term: term,
                  level: 'primary',
                  day_of_week: directAfter.day,
                  slot_code: directAfter.slot,
                  classroom: task.classroom,
                  subject_name: task.subject,
                  teacher_email: directAfter.teacher.email,
                  _allowCombined: task.allowCombined
                }, directAfter.tier, directAfter.windowMatched);
                return true;
              }
              // Revert handoff if it didn't unlock `task`
              removeEntry(existing);
              existing.teacher_email = ht.email;
              addEntry(existing, origTier, existing._windowMatched);
            }
          }
        }
        return false;
      }

      function diagnoseReason(task) {
        if (!task.candidates.length) {
          return 'ยังไม่มีครูที่สอนวิชานี้ในชั้น ' + task.classroom + ' (กำหนดในตารางมอบหมายหรือวิชาเอก)';
        }
        var allFull = task.candidates.every(function (c) {
          return (teacherLoad[norm(c.teacher.email)] || 0) >= c.teacher.maxPeriodsPerWeek;
        });
        if (allFull) {
          var names = task.candidates.map(function (c) {
            return c.teacher.name + ' (' + (teacherLoad[norm(c.teacher.email)] || 0) + '/' + c.teacher.maxPeriodsPerWeek + ')';
          }).join(', ');
          return 'ครูเต็มเพดานคาบแล้ว: ' + names + ' — เพิ่มเพดานคาบหรือกดปรับเพดานอัตโนมัติ';
        }
        var roomFreeCount = 0;
        DAYS.forEach(function (d) {
          PRIMARY_SLOTS.forEach(function (s) {
            if (!roomSlotUsed[task.classroom + '|' + d + '|' + s]) roomFreeCount++;
          });
        });
        if (roomFreeCount === 0) {
          return 'ตารางห้อง ' + task.classroom + ' เต็ม 30/30 คาบแล้ว (จำนวนคาบรวมของชั้นนี้เกิน 30)';
        }
        return 'ช่องว่างของห้อง ' + task.classroom + ' ชนกับคาบสอนหรือเวรอาหารของครูที่รับผิดชอบ';
      }

      var pending = [];
      tasks.forEach(function (wrap) {
        var task = wrap.task;
        stats.totalRequested++;
        var best = findBestDirect(task);
        if (best) {
          addEntry({
            academic_year: academicYear,
            term: term,
            level: 'primary',
            day_of_week: best.day,
            slot_code: best.slot,
            classroom: task.classroom,
            subject_name: task.subject,
            teacher_email: best.teacher.email,
            _allowCombined: task.allowCombined,
            _fixedSlot: Boolean(task.fixedSlot)
          }, best.tier, best.windowMatched);
        } else {
          pending.push(task);
        }
      });

      // Repair passes on pending tasks (respecting primary/secondary/pinned first)
      for (var pass = 0; pass < 2 && pending.length > 0; pass++) {
        var stillPending = [];
        pending.forEach(function (task) {
          var direct = findBestDirect(task);
          if (direct) {
            addEntry({
              academic_year: academicYear,
              term: term,
              level: 'primary',
              day_of_week: direct.day,
              slot_code: direct.slot,
              classroom: task.classroom,
              subject_name: task.subject,
              teacher_email: direct.teacher.email,
              _allowCombined: task.allowCombined
            }, direct.tier, direct.windowMatched);
            return;
          }
          if (!trySwapRepair(task)) stillPending.push(task);
        });
        pending = stillPending;
      }

      // Pass 3 (Emergency Backup for non-pinned tasks ONLY): if primary/secondary teachers are 100% full,
      // allow any other free primary teacher allowed for this room as fallback so the timetable finishes 100%
      if (pending.length > 0) {
        var finalPending = [];
        pending.forEach(function (task) {
          if (task.pinnedEmail) { finalPending.push(task); return; }
          var origCands = task.candidates;
          var existingSet = {};
          origCands.forEach(function (c) { existingSet[norm(c.teacher.email)] = true; });
          var expanded = origCands.slice();
          primaryTeachers.forEach(function (t) {
            if (!canTeachRoom(t, task.classroom)) return;
            if (existingSet[norm(t.email)]) return;
            expanded.push({ teacher: t, tier: 'fallback', bonus: 2 });
          });
          task.candidates = expanded;
          var directFb = findBestDirect(task);
          if (directFb) {
            addEntry({
              academic_year: academicYear,
              term: term,
              level: 'primary',
              day_of_week: directFb.day,
              slot_code: directFb.slot,
              classroom: task.classroom,
              subject_name: task.subject,
              teacher_email: directFb.teacher.email,
              _allowCombined: task.allowCombined
            }, directFb.tier, directFb.windowMatched);
            return;
          }
          if (!trySwapRepair(task, true)) {
            task.candidates = origCands;
            finalPending.push(task);
          }
        });
        pending = finalPending;
      }

      pending.forEach(function (task) {
        unplaced.push({
          classroom: task.classroom,
          subject: task.subject,
          reason: diagnoseReason(task)
        });
      });

      return { entries: entries, unplaced: unplaced, stats: stats };
    }

    // Multi-restart (up to 6 deterministic seeds), early exit as soon as 0 unplaced!
    var bestRun = null;
    for (var seed = 0; seed < 6; seed++) {
      var res = runAttempt(seed);
      if (
        !bestRun ||
        res.unplaced.length < bestRun.unplaced.length ||
        (res.unplaced.length === bestRun.unplaced.length &&
          (res.stats.primaryMatches * 2 + res.stats.windowMatches) > (bestRun.stats.primaryMatches * 2 + bestRun.stats.windowMatches))
      ) {
        bestRun = res;
      }
      if (bestRun.unplaced.length === 0) break;
    }

    var cleanEntries = bestRun.entries.map(function (e) {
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

    return { entries: cleanEntries, unplaced: bestRun.unplaced, stats: bestRun.stats };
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
