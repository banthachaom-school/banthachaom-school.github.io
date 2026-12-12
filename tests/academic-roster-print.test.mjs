import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const roster = require('../ระบบวิชาการ/js/academic-roster-print.js');

test('toThaiDigits and formatThaiClassroomOfficial produce official Thai labels', () => {
  assert.equal(roster.toThaiDigits('2569'), '๒๕๖๙');
  assert.equal(roster.formatThaiClassroomOfficial('อ.2', false), 'ชั้นอนุบาลปีที่ 2');
  assert.equal(roster.formatThaiClassroomOfficial('ป.1', false), 'ชั้นประถมศึกษาปีที่ 1');
  assert.equal(roster.formatThaiClassroomOfficial('ป.6/1', true), 'ชั้นประถมศึกษาปีที่ ๖/๑');
});

test('groupAndSortRoster filters active students, orders Thai classrooms & student_no properly', () => {
  const students = [
    { academic_year: '2569', classroom: 'ป.2', student_no: 2, school_student_number: '202', prefix: 'ด.ญ.', first_name: 'ข', last_name: 'ดี', status: 'active' },
    { academic_year: '2569', classroom: 'อ.2', student_no: 1, school_student_number: '001', prefix: 'ด.ช.', first_name: 'ก', last_name: 'ดี', status: 'active' },
    { academic_year: '2569', classroom: 'ป.2', student_no: 1, school_student_number: '201', prefix: 'ด.ช.', first_name: 'ค', last_name: 'ดี', status: 'active' },
    { academic_year: '2569', classroom: 'ป.2', student_no: 3, school_student_number: '203', prefix: 'ด.ช.', first_name: 'ง', last_name: 'ย้าย', status: 'transferred' },
  ];
  const groups = roster.groupAndSortRoster(students, { academicYear: '2569', classroom: 'ALL' });
  assert.equal(groups.length, 2);
  assert.equal(groups[0].classroom, 'อ.2');
  assert.equal(groups[1].classroom, 'ป.2');
  assert.equal(groups[1].students.length, 2); // transferred excluded!
  assert.equal(groups[1].students[0].school_student_number, '201');
  assert.equal(groups[1].students[1].school_student_number, '202');
});

test('buildRosterSheetHtml and buildRosterCsv support Thai digits, split names, check cols, write cols, gender summary & signature', () => {
  const students = [
    { classroom: 'ป.1', student_no: 1, school_student_number: '0101', prefix: 'ด.ช.', first_name: 'สมชาย', last_name: 'ใจดี', status: 'active' },
    { classroom: 'ป.1', student_no: 2, school_student_number: '0102', prefix: 'ด.ญ.', first_name: 'มานี', last_name: 'มีตา', status: 'active' },
  ];
  const html = roster.buildRosterSheetHtml('ป.1', students, {
    title: 'แบบบันทึกการเช็คชื่อ',
    academicYear: '2569',
    useThaiDigits: true,
    splitName: true,
    checkCount: 5,
    checkHeaderMode: 'number',
    writeCols: [{ label: 'หมายเหตุ', width: 'md' }],
    teacherName: 'นางสาวสมใจ รักดี'
  });
  assert.ok(html.includes('ชั้นประถมศึกษาปีที่ ๑'));
  assert.ok(html.includes('ปีการศึกษา ๒๕๖๙'));
  assert.ok(html.includes('๐๑๐๑'));
  assert.ok(html.includes('<th>คำนำหน้า</th>') || html.includes('>คำนำหน้า</th>'));
  assert.ok(html.includes('ชาย ๑ คน · หญิง ๑ คน'));
  assert.ok(html.includes('นางสาวสมใจ รักดี'));

  const csv = roster.buildRosterCsv([{ classroom: 'ป.1', students }], {
    splitName: false,
    checkCount: 2,
    checkHeaderMode: 'number',
    writeCols: [{ label: 'หมายเหตุ', width: 'md' }]
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('ชั้นเรียน,ที่,เลขประจำตัว,ชื่อ-สกุล,1,2,หมายเหตุ'));
  assert.ok(csv.includes('ป.1,1,0101,ด.ช.สมชาย ใจดี,,,'));
});
