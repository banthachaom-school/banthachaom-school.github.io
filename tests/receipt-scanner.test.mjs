import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const RS = require('../ระบบบริหารงาน/js/receipt-scanner.js');

test('matchVendorFromList matches by 13-digit tax ID first, then fuzzy Thai vendor name', () => {
  const vendors = [
    { id: 'v1', name: 'หจก. อุทัยเครื่องเขียน', tax_id: '0613555000123' },
    { id: 'v2', name: 'ร้านท่าชะอมการค้า', tax_id: '1234567890123' }
  ];
  assert.equal(RS.matchVendorFromList('ชื่อไม่ตรง', '0-6135-55000-12-3', vendors)?.id, 'v1');
  assert.equal(RS.matchVendorFromList('ท่าชะอมการค้า', '', vendors)?.id, 'v2');
  assert.equal(RS.matchVendorFromList('ร้านอื่น', '', vendors), null);
});

test('normalizeParsedReceipt converts BE year, computes missing unit prices, and preserves VAT mode', () => {
  const out = RS.normalizeParsedReceipt({
    vendor_name: 'ร้านท่าชะอมการค้า',
    vendor_tax_id: '๑๒๓๔๕๖๗๘๙๐๑๒๓',
    receipt_date: '2569-12-17',
    receipt_book: '๐๐๑',
    receipt_no: '๑๒๕/๖๙',
    has_vat: true,
    vat_mode: 'inclusive',
    total_amount: '1,070.00',
    items: [
      { description: 'กระดาษ A4', quantity: '5', unit: 'รีม', unit_price: '', amount: '600' },
      { description: 'หมึกพิมพ์', quantity: 1, unit: 'ขวด', unit_price: 470, amount: '' }
    ]
  });
  assert.equal(out.receipt_date, '2026-12-17');
  assert.equal(out.vendor_tax_id, '1234567890123');
  assert.equal(out.receipt_book, '001');
  assert.equal(out.receipt_no, '125/69');
  assert.equal(out.items.length, 2);
  assert.equal(out.items[0].unit_price, 120);
  assert.equal(out.items[1].amount, 470);
  assert.equal(out.items_sum, 1070);
});

test('parseReceiptText extracts vendor, receipt no, VAT flag, and itemized lines from Thai text / Excel paste', () => {
  const sample = [
    'ร้านท่าชะอมการค้า เลขประจำตัวผู้เสียภาษี 1234567890123',
    'ใบกำกับภาษี เล่มที่ 002 เลขที่ 145/69',
    '1. กระดาษ A4 80 แกรม 5 รีม 120 600',
    '2. ปากกาไวท์บอร์ด 10 ด้าม x 25 = 250',
    'รวมทั้งสิ้น 850.00 บาท'
  ].join('\n');

  const parsed = RS.parseReceiptText(sample);
  assert.equal(parsed.vendor_name, 'ร้านท่าชะอมการค้า');
  assert.equal(parsed.vendor_tax_id, '1234567890123');
  assert.equal(parsed.receipt_book, '002');
  assert.equal(parsed.receipt_no, '145/69');
  assert.equal(parsed.has_vat, true);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].description, 'กระดาษ A4 80 แกรม');
  assert.equal(parsed.items[0].amount, 600);
  assert.equal(parsed.items[1].unit_price, 25);
  assert.equal(parsed.total_amount, 850);
});
