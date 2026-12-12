import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sched = require('../ระบบวิชาการ/js/academic-timetable-scheduler.js');

test('DEFAULT_SUBJECTS Lower (ป.1-ป.3) and Upper (ป.4-ป.6) periods both sum to exactly 30 periods/week', () => {
  const report = sched.analyzeCapacity({
    term: '1',
    subjects: sched.DEFAULT_SUBJECTS,
    teachers: [{ email: 't1', name: 'ครูเอ', primarySubjects: ['ภาษาไทย'], maxPeriodsPerWeek: 30 }]
  });
  assert.equal(report.lowerPerRoom, 30);
  assert.equal(report.upperPerRoom, 30);
  assert.equal(sched.periodsForRoom(sched.DEFAULT_SUBJECTS[0], 'ป.1', '1'), 5); // ภาษาไทย ป.ต้น = 5
  assert.equal(sched.periodsForRoom(sched.DEFAULT_SUBJECTS[0], 'ป.4', '1'), 4); // ภาษาไทย ป.ปลาย = 4
});

test('allowedRooms hard constraint restricts teacher strictly to selected rooms and flags uncovered rooms in Pre-Flight', () => {
  const subjects = [
    { name: 'คณิตศาสตร์', lowerPeriods: 5, upperPeriods: 4, termScope: 'both', preferWindow: 'morning', enabled: true }
  ];
  const teachers = [
    // Like the user: teaches Math only in ป.1, ป.4, ป.5, ป.6
    { email: 'pam@school', name: 'ครูแพม', primarySubjects: ['คณิตศาสตร์'], allowedRooms: ['ป.1', 'ป.4', 'ป.5', 'ป.6'], dutySlots: ['1|P3', '1|P4'], maxPeriodsPerWeek: 24 },
    // Another teacher teaches Math in ป.2, ป.3
    { email: 'b@school', name: 'ครูบี', primarySubjects: ['คณิตศาสตร์'], allowedRooms: ['ป.2', 'ป.3'], dutySlots: [], maxPeriodsPerWeek: 24 }
  ];

  // Check uncovered rooms warning when teacher B is missing
  const preMissing = sched.analyzeCapacity({ term: '1', subjects, teachers: [teachers[0]] });
  assert.equal(preMissing.ok, false);
  assert.ok(preMissing.missingByRoom.some((m) => m.subject === 'คณิตศาสตร์' && m.rooms.includes('ป.2') && m.rooms.includes('ป.3')));

  // Generate with both teachers + kitchen duty blocker on Mon P3 & P4 for pam@school
  const gen = sched.generateTimetable({ term: '1', subjects, teachers });
  const pamEntries = gen.entries.filter((e) => e.teacher_email === 'pam@school');
  assert.equal(pamEntries.length, 5 + 4 + 4 + 4); // ป.1(5) + ป.4(4) + ป.5(4) + ป.6(4) = 17!
  assert.ok(pamEntries.every((e) => ['ป.1', 'ป.4', 'ป.5', 'ป.6'].includes(e.classroom)));
  assert.ok(pamEntries.every((e) => !(e.day_of_week === 1 && (e.slot_code === 'P3' || e.slot_code === 'P4'))));
});

test('termScope filters Term 1-only and Term 2-only subjects cleanly', () => {
  const subj = { name: 'วิชาเสริม 20 ชม.', lowerPeriods: 1, upperPeriods: 1, termScope: '1', enabled: true };
  assert.equal(sched.periodsForRoom(subj, 'ป.1', '1'), 1);
  assert.equal(sched.periodsForRoom(subj, 'ป.1', '2'), 0);
});

test('mapStaffGroupToSubjects and isNonTeachingStaff map Thai OBEC staff groups accurately', () => {
  assert.equal(sched.isNonTeachingStaff({ position: 'ผู้อำนวยการโรงเรียน', subject_group: 'ผู้บริหาร' }), true);
  assert.equal(sched.isNonTeachingStaff({ position: 'ครู คศ.2', subject_group: 'กลุ่มสาระฯ คณิตศาสตร์' }), false);
  const sci = sched.mapStaffGroupToSubjects('กลุ่มสาระฯ วิทยาศาสตร์และเทคโนโลยี', 'ครู');
  assert.ok(sci.includes('วิทยาศาสตร์และเทคโนโลยี'));
  assert.ok(sci.includes('วิทยาการคำนวณ/คอมพิวเตอร์'));
});

test('teacherAssignments (Subject x Room pins) strictly assigns Math ป.1,4,5,6 and English ป.4-6 per teacher', () => {
  const subjects = [
    { name: 'คณิตศาสตร์', lowerPeriods: 5, upperPeriods: 4, termScope: 'both', preferWindow: 'morning', enabled: true },
    { name: 'ภาษาอังกฤษ', lowerPeriods: 4, upperPeriods: 3, termScope: 'both', preferWindow: 'morning', enabled: true }
  ];
  const teachers = [
    { email: 'pam', name: 'ครูแพม', primarySubjects: ['คณิตศาสตร์'], maxPeriodsPerWeek: 24 },
    { email: 'engUpper', name: 'ครูอังกฤษ ป.ปลาย', primarySubjects: ['ภาษาอังกฤษ'], maxPeriodsPerWeek: 24 },
    { email: 'lowerT', name: 'ครู ป.ต้น', primarySubjects: ['คณิตศาสตร์', 'ภาษาอังกฤษ'], maxPeriodsPerWeek: 24 }
  ];
  const teacherAssignments = {
    'คณิตศาสตร์|ป.1': 'pam',
    'คณิตศาสตร์|ป.4': 'pam',
    'คณิตศาสตร์|ป.5': 'pam',
    'คณิตศาสตร์|ป.6': 'pam',
    'คณิตศาสตร์|ป.2': 'lowerT',
    'คณิตศาสตร์|ป.3': 'lowerT',
    'ภาษาอังกฤษ|ป.4': 'engUpper',
    'ภาษาอังกฤษ|ป.5': 'engUpper',
    'ภาษาอังกฤษ|ป.6': 'engUpper',
    'ภาษาอังกฤษ|ป.1': 'lowerT',
    'ภาษาอังกฤษ|ป.2': 'lowerT',
    'ภาษาอังกฤษ|ป.3': 'lowerT'
  };

  const pre = sched.analyzeCapacity({ term: '1', subjects, teachers, teacherAssignments });
  assert.equal(pre.pinnedLoadByEmail.pam, 17);
  assert.equal(pre.pinnedLoadByEmail.engupper, 9);
  assert.equal(pre.pinnedLoadByEmail.lowert, 22);
  assert.equal(pre.ok, true);

  const gen = sched.generateTimetable({ term: '1', subjects, teachers, teacherAssignments });
  const pamMath = gen.entries.filter((e) => e.teacher_email === 'pam');
  assert.equal(pamMath.length, 17);
  assert.ok(pamMath.every((e) => e.subject_name === 'คณิตศาสตร์' && ['ป.1', 'ป.4', 'ป.5', 'ป.6'].includes(e.classroom)));

  const engEntries = gen.entries.filter((e) => e.teacher_email === 'engUpper');
  assert.equal(engEntries.length, 9);
  assert.ok(engEntries.every((e) => e.subject_name === 'ภาษาอังกฤษ' && ['ป.4', 'ป.5', 'ป.6'].includes(e.classroom)));
});

test('Full-school stress test: 6 primary rooms x 30 periods (180 total) with 6 teachers + kitchen duty places 180/180 with 0 unplaced & 0 conflicts', () => {
  const teachers = [
    { email: 't1', name: 'ครูแพม', homeroom: 'ป.4', primarySubjects: ['คณิตศาสตร์', 'ลูกเสือ–เนตรนารี'], secondarySubjects: ['วิทยาการคำนวณ/คอมพิวเตอร์', 'ชุมนุม/ลดเวลาเรียน'], dutySlots: ['1|P3', '1|P4'], maxPeriodsPerWeek: 28 },
    { email: 't2', name: 'ครูมาลี', homeroom: 'ป.1', primarySubjects: ['ภาษาไทย', 'ภาษาอังกฤษ'], secondarySubjects: ['แนะแนว', 'หน้าที่พลเมือง'], dutySlots: [], maxPeriodsPerWeek: 28 },
    { email: 't3', name: 'ครูวิชัย', homeroom: 'ป.5', primarySubjects: ['วิทยาศาสตร์และเทคโนโลยี', 'สุขศึกษาและพลศึกษา'], secondarySubjects: ['วิทยาการคำนวณ/คอมพิวเตอร์', 'ชุมนุม/ลดเวลาเรียน', 'ลูกเสือ–เนตรนารี'], dutySlots: ['3|P4'], maxPeriodsPerWeek: 29 },
    { email: 't4', name: 'ครูนภา', homeroom: 'ป.6', primarySubjects: ['ภาษาอังกฤษ', 'สังคมศึกษา ศาสนา และวัฒนธรรม', 'ประวัติศาสตร์'], secondarySubjects: ['ภาษาต่างประเทศเพิ่มเติม', 'แนะแนว'], dutySlots: [], maxPeriodsPerWeek: 28 },
    { email: 't5', name: 'ครูอารี', homeroom: 'ป.2', primarySubjects: ['ศิลปะ (ทัศนศิลป์/ดนตรี/นาฏศิลป์)', 'การงานอาชีพ'], secondarySubjects: ['ภาษาไทย', 'คณิตศาสตร์', 'หน้าที่พลเมือง'], dutySlots: [], maxPeriodsPerWeek: 28 },
    { email: 't6', name: 'ครูสมศรี', homeroom: 'ป.3', primarySubjects: ['คณิตศาสตร์', 'สังคมศึกษา ศาสนา และวัฒนธรรม'], secondarySubjects: ['วิทยาศาสตร์และเทคโนโลยี', 'ภาษาไทย', 'ประวัติศาสตร์'], dutySlots: [], maxPeriodsPerWeek: 28 },
    { email: 't7', name: 'ครูสายฝน', homeroom: '', primarySubjects: ['ภาษาไทย', 'กิจกรรมเข้าสี / สวดมนต์'], secondarySubjects: ['แนะแนว', 'ชุมนุม/ลดเวลาเรียน'], dutySlots: [], maxPeriodsPerWeek: 28 }
  ];
  const teacherAssignments = {
    'คณิตศาสตร์|ป.1': 't1',
    'คณิตศาสตร์|ป.4': 't1',
    'คณิตศาสตร์|ป.5': 't1',
    'คณิตศาสตร์|ป.6': 't1',
    'ภาษาอังกฤษ|ป.4': 't4',
    'ภาษาอังกฤษ|ป.5': 't4',
    'ภาษาอังกฤษ|ป.6': 't4'
  };

  const gen = sched.generateTimetable({
    term: '1',
    subjects: sched.DEFAULT_SUBJECTS,
    teachers,
    teacherAssignments
  });

  assert.equal(gen.stats.totalRequested, 180);
  assert.equal(gen.unplaced.length, 0, 'Expected 0 unplaced, got: ' + JSON.stringify(gen.unplaced.slice(0, 3)));
  assert.equal(gen.stats.placedCount, 180);

  // Verify zero room collisions & zero kitchen duty violations
  const roomSlots = new Set();
  gen.entries.forEach((e) => {
    const rk = `${e.classroom}|${e.day_of_week}|${e.slot_code}`;
    assert.equal(roomSlots.has(rk), false, 'Duplicate room slot: ' + rk);
    roomSlots.add(rk);
    if (e.teacher_email === 't1') assert.ok(!(e.day_of_week === 1 && (e.slot_code === 'P3' || e.slot_code === 'P4')));
    if (e.teacher_email === 't3') assert.ok(!(e.day_of_week === 3 && e.slot_code === 'P4'));
  });
});

test('fixedSlot places Scout on Thursday P6 (or P1) and Color/Prayer on Friday P6 across all 6 classrooms', () => {
  const teachers = [
    { email: 't1', name: 'ครู 1', primarySubjects: ['ลูกเสือ–เนตรนารี'], maxPeriodsPerWeek: 30 },
    { email: 't2', name: 'ครู 2', primarySubjects: ['ภาษาไทย'], maxPeriodsPerWeek: 30 }
  ];
  const subjects = [
    { name: 'ลูกเสือ–เนตรนารี', lowerPeriods: 1, upperPeriods: 1, allowCombined: true, fixedSlot: '4|P1', enabled: true },
    { name: 'กิจกรรมเข้าสี / สวดมนต์', lowerPeriods: 1, upperPeriods: 1, allowCombined: true, fixedSlot: '5|P6', enabled: true }
  ];
  const gen = sched.generateTimetable({ term: '1', subjects, teachers });
  const scouts = gen.entries.filter((e) => e.subject_name === 'ลูกเสือ–เนตรนารี');
  const prayers = gen.entries.filter((e) => e.subject_name === 'กิจกรรมเข้าสี / สวดมนต์');
  assert.equal(scouts.length, 6);
  assert.ok(scouts.every((e) => e.day_of_week === 4 && e.slot_code === 'P1'));
  assert.equal(prayers.length, 6);
  assert.ok(prayers.every((e) => e.day_of_week === 5 && e.slot_code === 'P6'));
});
