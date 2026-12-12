import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sched = require('../ระบบวิชาการ/js/academic-timetable-scheduler.js');

test('DEFAULT_SUBJECTS active periods sum to exactly 30 periods/week (5x6)', () => {
  const active = sched.getActiveSubjects(sched.DEFAULT_SUBJECTS);
  const sum = active.reduce((acc, s) => acc + Number(s.periodsPerWeek || 0), 0);
  assert.equal(sum, 30);
  assert.ok(active.some((s) => s.name === 'ประวัติศาสตร์'));
  assert.ok(active.some((s) => s.name === 'วิทยาการคำนวณ/คอมพิวเตอร์'));
  assert.ok(active.some((s) => s.name === 'แนะแนว'));
});

test('mapStaffGroupToSubjects and isNonTeachingStaff map Thai OBEC staff groups accurately', () => {
  assert.equal(sched.isNonTeachingStaff({ position: 'ผู้อำนวยการโรงเรียน', subject_group: 'ผู้บริหาร' }), true);
  assert.equal(sched.isNonTeachingStaff({ position: 'นักการภารโรง', subject_group: 'งานอาคารสถานที่' }), true);
  assert.equal(sched.isNonTeachingStaff({ position: 'ครู คศ.2', subject_group: 'กลุ่มสาระฯ คณิตศาสตร์' }), false);

  const sci = sched.mapStaffGroupToSubjects('กลุ่มสาระฯ วิทยาศาสตร์และเทคโนโลยี', 'ครู');
  assert.ok(sci.includes('วิทยาศาสตร์และเทคโนโลยี'));
  assert.ok(sci.includes('วิทยาการคำนวณ/คอมพิวเตอร์'));

  const soc = sched.mapStaffGroupToSubjects('กลุ่มสาระฯ สังคมศึกษาฯ', 'ครู');
  assert.ok(soc.includes('สังคมศึกษา ศาสนา และวัฒนธรรม'));
  assert.ok(soc.includes('ประวัติศาสตร์'));
});

test('analyzeCapacity warns when enabled subjects exceed 30 periods/week and ignores disabled subjects', () => {
  const overSubjects = sched.DEFAULT_SUBJECTS.map((s) => Object.assign({}, s, { enabled: true }));
  const report = sched.analyzeCapacity({
    subjects: overSubjects,
    teachers: [{ email: 't1', name: 'ครูเอ', primarySubjects: ['ภาษาไทย'], maxPeriodsPerWeek: 30 }]
  });
  assert.ok(report.periodsPerRoom > 30);
  assert.equal(report.ok, false);
  assert.ok(report.warnings.some((w) => w.includes('เกินตาราง 5 วัน × 6 คาบ')));
});
