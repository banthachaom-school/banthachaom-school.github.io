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
