import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SarabunUtils = require('../ระบบสารบัญ/js/sarabun-utils.js');

test('parseThaiOfficialDoc normalizes broken PDF Thai glyphs and extracts all 5 official fields', () => {
  const brokenPdf = [
    'ด่ วน ที่ สุด',
    'ส่ วนราชการ สพป.ชัยนาท กลุ่มส่งเสริมการจัดการศึกษา โทร ๐๕๖-๔๑๑-๒๓๔',
    'ที่ ศธ ๐๔๐๔๑/ ว ๑๒๓๔   วันที่ ๑๖ ธันวาคม ๒๕๖๙',
    'เรื่ อง ขอเชิญประชุมชี้แจงแนวทางการดำเนินงาน',
    'โครงการอาหารกลางวัน ประจำปีงบประมาณ ๒๕๗๐',
    'เรียน ผู้อำนวยการโรงเรียนบ้านท่าชะอม'
  ].join('\n');

  const parsed = SarabunUtils.parseThaiOfficialDoc(brokenPdf, 'scan_doc.pdf');
  assert.equal(parsed.urgency, 'most_urgent');
  assert.equal(parsed.docNo, 'ศธ 04041/ว 1234');
  assert.equal(parsed.docDate, '16 ธันวาคม 2569');
  assert.equal(parsed.fromOrg, 'สพป.ชัยนาท กลุ่มส่งเสริมการจัดการศึกษา');
  assert.equal(parsed.titleMatched, true);
  assert.match(parsed.title, /^ขอเชิญประชุมชี้แจงแนวทางการดำเนินงาน โครงการอาหารกลางวัน/);
  assert.equal(parsed.extractedFields, 5);
});

test('parseThaiOfficialDoc avoids false positive urgency from ส่วนราชการ and falls back to filename', () => {
  const plain = 'ส่วนราชการ โรงเรียนบ้านท่าชะอม\nลงวันที่ 10 พ.ย. 2569\nขออนุมัติดำเนินการ';
  const parsed = SarabunUtils.parseThaiOfficialDoc(plain, 'บันทึกข้อความ_ซื้อวัสดุ.docx');
  assert.equal(parsed.urgency, 'normal');
  assert.equal(parsed.docDate, '10 พ.ย. 2569');
  assert.equal(parsed.titleMatched, false);
  assert.equal(parsed.title, 'บันทึกข้อความ_ซื้อวัสดุ');
});

test('composeGasNote & buildLineShareMessage format cleanly without blank lines or leaked tags', () => {
  const entry = {
    recvNo: '003/2569',
    urgency: 'very_urgent',
    title: 'แจ้งจัดส่งข้อมูลนักเรียน DMC รอบ 2',
    fromOrg: 'สพป.ชัยนาท',
    docNo: 'ศธ 04041/98',
    docDate: '16 ธันวาคม 2569',
    teachers: ['นายภานุวัฒน์', 'นางสาวสมหญิง'],
    mentionAll: false,
    dueDate: '2026-12-20',
    note: 'เพื่อดำเนินการและรายงานผล',
    driveUrl: 'https://drive.google.com/file/d/abc123/view'
  };

  const gasNote = SarabunUtils.composeGasNote(entry);
  assert.match(gasNote, /ด่วนมาก/);
  assert.match(gasNote, /ศธ 04041\/98/);
  assert.match(gasNote, /20 ธ\.ค\. 2569/);
  assert.match(gasNote, /เพื่อดำเนินการและรายงานผล/);

  const lineMsg = SarabunUtils.buildLineShareMessage(entry);
  assert.match(lineMsg, /^🔥 \[ด่วนมาก\] แจ้งหนังสือเข้า/);
  assert.match(lineMsg, /รับที่ 003\/2569/);
  assert.match(lineMsg, /ภายใน 20 ธ\.ค\. 2569/);
  assert.match(lineMsg, /https:\/\/drive\.google\.com\/file\/d\/abc123\/view/);
  assert.equal(lineMsg.split('\n').some(l => l.trim() === ''), false);
});

test('nextReceiveNo, upsertRegistryRecord, filterRegistryRecords, and recordsToCsv work end-to-end', () => {
  const existing = [
    {
      id: 'rec_1',
      year: '2569',
      recvNo: '002/2569',
      recvDate: '2026-12-15',
      docNo: 'ศธ 04041/10',
      fromOrg: 'สพป.ชัยนาท',
      title: 'อบรม PLC ออนไลน์',
      urgency: 'normal',
      teachers: ['นายก'],
      status: 'pending',
      driveUrl: 'https://drive.google.com/file/d/111/view'
    },
    {
      id: 'rec_2',
      year: '2569',
      recvNo: '001/2569',
      recvDate: '2026-12-14',
      docNo: 'ศธ 04041/05',
      fromOrg: 'จังหวัดชัยนาท',
      title: 'งานวันครู',
      urgency: 'urgent',
      teachers: ['นางข'],
      mentionAll: true,
      status: 'done',
      driveUrl: 'https://drive.google.com/file/d/222/view'
    }
  ];

  assert.equal(SarabunUtils.nextReceiveNo(existing, '2569'), '003/2569');
  assert.equal(SarabunUtils.nextReceiveNo(existing, '2570'), '001/2570');

  // Deduplication on retry with same driveUrl
  const afterRetry = SarabunUtils.upsertRegistryRecord(existing, {
    id: 'rec_new',
    year: '2569',
    recvNo: '002/2569',
    title: 'อบรม PLC ออนไลน์ (อัปเดต)',
    driveUrl: 'https://drive.google.com/file/d/111/view'
  });
  assert.equal(afterRetry.length, 2);
  assert.equal(afterRetry[0].title, 'อบรม PLC ออนไลน์ (อัปเดต)');

  // Filter by teacher (mentionAll matches any teacher too)
  const forTeacherKh = SarabunUtils.filterRegistryRecords(afterRetry, { teacher: 'นางข' });
  assert.equal(forTeacherKh.length, 1);
  assert.equal(forTeacherKh[0].recvNo, '001/2569');

  const forTeacherKor = SarabunUtils.filterRegistryRecords(afterRetry, { teacher: 'นายก' });
  assert.equal(forTeacherKor.length, 2); // matches explicit นายก + mentionAll rec_2

  const csv = SarabunUtils.recordsToCsv(afterRetry);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /เลขทะเบียนรับ,วันที่รับ,เลขที่หนังสือ/);
  assert.match(csv, /002\/2569/);
});
