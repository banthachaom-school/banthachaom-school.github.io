import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sync = require('../ระบบออมทรัพย์/js/registry-sync.js');

test('normalizeStudentNameKey matches Thai prefixes and whitespace variations without creating duplicates', () => {
  assert.equal(sync.normalizeStudentNameKey('เด็กชาย สมชาย   ใจดี'), 'สมชาย ใจดี');
  assert.equal(sync.normalizeStudentNameKey('ด.ช.สมชาย ใจดี'), 'สมชาย ใจดี');
  assert.equal(sync.normalizeStudentNameKey('สมชาย ใจดี'), 'สมชาย ใจดี');
  assert.equal(sync.normalizeStudentNameKey('ด.ญ. มานี มีตา'), 'มานี มีตา');
  assert.equal(sync.normalizeStudentNameKey('นางสาว วิไล ใจงาม'), 'วิไล ใจงาม');
});

test('computeRegistrySyncPlan classifies add, update (preserving bankAccount), zero-balance transfer, blocked transfer, grade mismatch, and unmatched safely', () => {
  const registryRows = [
    // Already synced exact match
    { school_student_number: '1001', prefix: 'ด.ช.', first_name: 'สมชาย', last_name: 'ใจดี', classroom: 'ป.1', student_no: 1, status: 'active' },
    // Name/prefix + rollNo update (must preserve bankAccount!)
    { school_student_number: '1002', prefix: 'ด.ญ.', first_name: 'มานี', last_name: 'มีตา', classroom: 'ป.1', student_no: 2, status: 'active' },
    // Brand new student
    { school_student_number: '1003', prefix: 'ด.ช.', first_name: 'ปิติ', last_name: 'รักเรียน', classroom: 'ป.1', student_no: 3, status: 'active' },
    // Transferred with 0 balance -> safe to remove
    { school_student_number: '1004', prefix: 'ด.ช.', first_name: 'ชูใจ', last_name: 'ย้ายศูนย์', classroom: 'ป.2', student_no: 1, status: 'transferred' },
    // Transferred with 500 baht balance -> MUST be blocked!
    { school_student_number: '1005', prefix: 'ด.ญ.', first_name: 'วีระ', last_name: 'มีเงินค้าง', classroom: 'ป.2', student_no: 2, status: 'transferred' },
    // Different grade (already promoted in registry to ป.3, still in ป.2 in savings) -> gradeMismatch, NOT duplicate add!
    { school_student_number: '1006', prefix: 'ด.ช.', first_name: 'กล้า', last_name: 'เลื่อนชั้น', classroom: 'ป.3', student_no: 1, status: 'active' },
    // Out-of-scope grade (อ.1) -> skipped
    { school_student_number: '1007', prefix: 'ด.ช.', first_name: 'น้องเล็ก', last_name: 'อนุบาล', classroom: 'อ.1', student_no: 1, status: 'active' },
  ];

  const savingsByGrade = {
    'ป.1': {
      students: [
        { id: 's1', name: 'ด.ช.สมชาย ใจดี', rollNo: '1', balance: 120, bankAccount: '111-1' },
        { id: 's2', name: 'เด็กหญิงมานี มีตา', rollNo: '9', balance: 250, bankAccount: '222-2' },
        // Unmatched student (e.g. one of the 7 without IDs) -> NEVER deleted!
        { id: 's99', name: 'ด.ช.ไม่พบในทะเบียน กลาง', rollNo: '10', balance: 50, bankAccount: '' }
      ]
    },
    'ป.2': {
      students: [
        { id: 's4', name: 'ด.ช.ชูใจ ย้ายศูนย์', rollNo: '1', balance: 0, bankAccount: '' },
        { id: 's5', name: 'ด.ญ.วีระ มีเงินค้าง', rollNo: '2', balance: 500, bankAccount: '555-5' },
        { id: 's6', name: 'ด.ช.กล้า เลื่อนชั้น', rollNo: '3', balance: 300, bankAccount: '666-6' }
      ]
    }
  };

  const plan = sync.computeRegistrySyncPlan(registryRows, savingsByGrade);

  assert.equal(plan.alreadySyncedCount, 1);
  assert.equal(plan.toAdd.length, 1);
  assert.equal(plan.toAdd[0].name, 'ด.ช.ปิติ รักเรียน');
  assert.equal(plan.toAdd[0].grade, 'ป.1');

  assert.equal(plan.toUpdate.length, 1);
  assert.equal(plan.toUpdate[0].studentId, 's2');
  assert.equal(plan.toUpdate[0].newName, 'ด.ญ.มานี มีตา');
  assert.equal(plan.toUpdate[0].newRollNo, '2');
  assert.equal(plan.toUpdate[0].bankAccount, '222-2'); // Preserved!

  assert.equal(plan.toRemoveZero.length, 1);
  assert.equal(plan.toRemoveZero[0].studentId, 's4');
  assert.equal(plan.toRemoveZero[0].balance, 0);

  assert.equal(plan.blockedWithBalance.length, 1);
  assert.equal(plan.blockedWithBalance[0].studentId, 's5');
  assert.equal(plan.blockedWithBalance[0].balance, 500);

  assert.equal(plan.gradeMismatch.length, 1);
  assert.equal(plan.gradeMismatch[0].studentId, 's6');
  assert.equal(plan.gradeMismatch[0].savingsGrade, 'ป.2');
  assert.equal(plan.gradeMismatch[0].registryGrade, 'ป.3');

  assert.equal(plan.unmatchedInSavings.length, 1);
  assert.equal(plan.unmatchedInSavings[0].id, 's99');
  assert.equal(plan.skippedOtherGradeCount, 1);
});
