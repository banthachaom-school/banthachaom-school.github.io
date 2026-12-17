import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PS = require('../ระบบบริหารงาน/js/procurement-smart.js');

test('encodeProcMeta & decodeProcMeta round-trip cleanly and safely ignore legacy plain text', () => {
  const encoded = PS.encodeProcMeta({
    docMode: 'short',
    vatMode: 'exclusive',
    validityDays: 7,
    receiptBook: '002',
    receiptNo: '145/69',
    withdrawerId: 'staff-12'
  });
  assert.ok(encoded.startsWith('PROC_META_V1:'));
  const decoded = PS.decodeProcMeta(encoded);
  assert.deepEqual(decoded, {
    docMode: 'short',
    vatMode: 'exclusive',
    validityDays: 7,
    receiptBook: '002',
    receiptNo: '145/69',
    withdrawerId: 'staff-12'
  });

  // Legacy plain text in tor_qualification should fall back to defaults safely
  const legacy = PS.decodeProcMeta('เป็นผู้มีอาชีพขายพัสดุตามระเบียบ');
  assert.equal(legacy.docMode, null);
  assert.equal(legacy.vatMode, 'inclusive');
  assert.equal(legacy.validityDays, 1);
  assert.equal(legacy.receiptBook, '');
});

test('calcProcTotals prevents double-taxing inclusive VAT receipts while supporting exclusive VAT', () => {
  const noVat = PS.calcProcTotals(3000, false, 'inclusive');
  assert.deepEqual(noVat, { baseAmount: 3000, vatAmount: 0, grandTotal: 3000 });

  const inc = PS.calcProcTotals(1070, true, 'inclusive');
  assert.deepEqual(inc, { baseAmount: 1000, vatAmount: 70, grandTotal: 1070 });

  const exc = PS.calcProcTotals(1000, true, 'exclusive');
  assert.deepEqual(exc, { baseAmount: 1000, vatAmount: 70, grandTotal: 1070 });
});

test('inferDefaultDocMode switches to short mode at or below 5,000 baht', () => {
  assert.equal(PS.inferDefaultDocMode(4999), 'short');
  assert.equal(PS.inferDefaultDocMode(5000), 'short');
  assert.equal(PS.inferDefaultDocMode(5001), 'full');
  assert.equal(PS.inferDefaultDocMode(0), 'full');
});

test('addThaiBusinessDays and generateProcurementDateSchedule skip weekends and stay non-decreasing', () => {
  // 2026-12-18 is Friday -> +1 business day must be Monday 2026-12-21
  assert.equal(PS.addThaiBusinessDays('2026-12-18', 1), '2026-12-21');
  // 2026-12-19 is Saturday -> offset 0 snaps to Monday 2026-12-21
  assert.equal(PS.addThaiBusinessDays('2026-12-19', 0), '2026-12-21');

  const fullSched = PS.generateProcurementDateSchedule('2026-12-18', 'full');
  assert.equal(fullSched.date_request, '2026-12-18');
  assert.equal(fullSched.date_approve_tor, '2026-12-18');
  assert.equal(fullSched.date_request_buy, '2026-12-21');
  assert.equal(fullSched.date_due, '2026-12-22');

  const shortSched = PS.generateProcurementDateSchedule('2026-12-18', 'short');
  assert.equal(shortSched.date_approve_tor, '');
  assert.equal(shortSched.date_order_tor, '');
  assert.equal(shortSched.date_agree_tor, '');
  assert.equal(shortSched.date_order, '2026-12-18');
  assert.equal(shortSched.date_deliver, '2026-12-21');
});

test('getPresetDocIndices omits TOR #3-#7 in short mode and includes new vendor docs #17-#20', () => {
  const shortDocs = PS.getPresetDocIndices('short');
  assert.equal(shortDocs.includes(3), false);
  assert.equal(shortDocs.includes(6), false);
  assert.equal(shortDocs.includes(17), true);
  assert.equal(shortDocs.includes(18), true);
  assert.equal(shortDocs.includes(19), true);

  const fullDocs = PS.getPresetDocIndices('full');
  assert.equal(fullDocs.includes(3), true);
  assert.equal(fullDocs.includes(6), true);
  assert.equal(fullDocs.includes(20), true);
});
