import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const upgrades = require('../ระบบบริหารงาน/js/budget-upgrades.js');

const SAMPLE_PROJECTS = [
  { id: 'p1', name: 'โครงการพัฒนาวิชาการ', teacher_name: 'ครูเอ', budget_amount: 10000 },
  { id: 'p2', name: 'โครงการกีฬา', teacher_name: 'ครูบี', budget_amount: 5000 },
  { id: 'p3', name: 'โครงการห้องสมุด', teacher_name: 'ครูซี', budget_amount: 8000 },
  { id: 'p4', name: 'โครงการสิ่งแวดล้อม', teacher_name: 'ครูดี', budget_amount: 4000 },
];

const SAMPLE_PROC = [
  // Over-budget on p1 (10500 / 10000)
  { id: 'i1', seq: 1, title: 'ซื้อหนังสือเรียน', type: 'จัดซื้อ', project_id: 'p1', amount: 7000, withdraw_status: 'เบิกแล้ว', withdraw_no: 'บ.1', budget_source: 'เงินอุดหนุน', person: 'ครูเอ', report_date: '2026-06-01', projects: { name: 'โครงการพัฒนาวิชาการ' } },
  { id: 'i2', seq: 2, title: 'ซื้อกระดาษ A4', type: 'จัดซื้อ', project_id: 'p1', amount: 3500, withdraw_status: 'ยังไม่เบิก', withdraw_no: null, budget_source: 'เงินอุดหนุน', person: 'ครูเอ', report_date: null, projects: { name: 'โครงการพัฒนาวิชาการ' } },
  // Near-full on p2 (4500 / 5000 = 90%)
  { id: 'i3', seq: 3, title: 'ซื้อลูกฟุตบอล', type: 'จัดซื้อ', project_id: 'p2', amount: 4500, withdraw_status: 'เบิกแล้ว', withdraw_no: 'บ.2', budget_source: 'กิจกรรมพัฒนาผู้เรียน', person: 'ครูบี', report_date: '2026-06-02', projects: { name: 'โครงการกีฬา' } },
  // Unassigned pending + stale withdraw_no + missing date
  { id: 'i4', seq: 4, title: 'วัสดุดนตรี', type: 'จัดซื้อ', project_id: null, amount: 1650, withdraw_status: 'ยังไม่เบิก', withdraw_no: 'STALE-99', budget_source: 'เงินอุดหนุน', person: '' },
];

test('computeHealthIssues detects unassigned, stale withdraw_no, over-budget, near-full, untouched', () => {
  const h = upgrades.computeHealthIssues(SAMPLE_PROJECTS, SAMPLE_PROC);
  assert.equal(h.unassignedPending.length, 1);
  assert.equal(h.unassignedPending[0].id, 'i4');
  assert.equal(h.staleWithdrawNo.length, 1);
  assert.equal(h.staleWithdrawNo[0].id, 'i4');
  assert.equal(h.overBudget.length, 1);
  assert.equal(h.overBudget[0].name, 'โครงการพัฒนาวิชาการ');
  assert.equal(h.overBudget[0].spent, 10500);
  assert.equal(h.nearFull.length, 1);
  assert.equal(h.nearFull[0].name, 'โครงการกีฬา');
  assert.equal(h.nearFull[0].pct, 90);
  assert.equal(h.untouched.length, 2); // p3 & p4
  assert.equal(h.totalAlerts, 4); // 1 unassigned + 1 stale + 1 over + 1 near
});

test('computeExecutiveSummary separates paid, committed, and realAvailable accurately', () => {
  const s = upgrades.computeExecutiveSummary(SAMPLE_PROJECTS, SAMPLE_PROC);
  assert.equal(s.totalBudget, 27000);
  assert.equal(s.paidTotal, 11500);       // 7000 + 4500
  assert.equal(s.committedTotal, 5150);   // 3500 + 1650
  assert.equal(s.realAvailable, 10350);   // 27000 - 11500 - 5150
  assert.equal(s.sources.length, 2);
  assert.equal(s.sources[0].source, 'เงินอุดหนุน');
  assert.equal(s.sources[0].paid, 7000);
  assert.equal(s.sources[0].pending, 5150);
});

test('evaluateDocReadiness flags missing project, date, person and passes complete items', () => {
  const ok = upgrades.evaluateDocReadiness(SAMPLE_PROC[0]);
  assert.equal(ok.ready, true);
  assert.equal(ok.score, 5);
  assert.equal(ok.missing.length, 0);

  const warn = upgrades.evaluateDocReadiness(SAMPLE_PROC[3]);
  assert.equal(warn.ready, false);
  assert.ok(warn.missing.includes('โครงการ'));
  assert.ok(warn.missing.includes('วันที่รายงาน'));
  assert.ok(warn.missing.includes('ผู้รับผิดชอบ'));
});

test('buildExecutiveCsv emits UTF-8 BOM, headers, and escaped cells', () => {
  const csv = upgrades.buildExecutiveCsv('2569', [
    ...SAMPLE_PROJECTS,
    { id: 'p5', name: 'โครงการ "ทดสอบ", พิเศษ', teacher_name: 'ครูจี', budget_amount: 1000 },
  ], SAMPLE_PROC);
  assert.ok(csv.startsWith('\uFEFF'), 'Must start with UTF-8 BOM for Thai Excel compatibility');
  assert.ok(csv.includes('สรุปงบประมาณและพัสดุผู้บริหาร,ปีงบประมาณ 2569'));
  assert.ok(csv.includes('คงเหลือใช้ได้จริง,11350.00'));
  assert.ok(csv.includes('"โครงการ ""ทดสอบ"", พิเศษ"'));
});

test('computeWithdrawBasket ignores paid items, groups by source, and flags missing project/source', () => {
  const proc = [
    ...SAMPLE_PROC,
    { id: 'i5', seq: 5, title: 'จ้างซ่อมลำโพง', type: 'จัดจ้าง', project_id: 'p2', amount: 2200, withdraw_status: 'ยังไม่เบิก', budget_source: '', person: 'ครูกิตติ', projects: { name: 'โครงการกีฬา' } },
  ];
  // Select i1 (paid - must be excluded), i2 (unpaid, เงินอุดหนุน), i4 (unpaid, no project), i5 (unpaid, no source)
  const b = upgrades.computeWithdrawBasket(proc, ['i1', 'i2', 'i4', 'i5']);
  assert.equal(b.count, 3);
  assert.equal(b.totalAmount, 3500 + 1650 + 2200);
  assert.equal(b.missingProjectCount, 1);
  assert.equal(b.missingSourceCount, 1);
  assert.equal(b.readyCount, 2);
  assert.equal(b.bySource.length, 2);
  assert.equal(b.bySource[0].source, 'เงินอุดหนุน');
  assert.equal(b.bySource[0].amount, 5150);
  assert.equal(b.bySource[1].source, 'ยังไม่ระบุแหล่งงบ');
  assert.equal(b.bySource[1].missing, true);

  const lineText = upgrades.buildWithdrawLineText('2569', b);
  assert.ok(lineText.includes('สรุปรายการรอเบิกส่งการเงิน'));
  assert.ok(lineText.includes('7,350.00 บาท'));
  assert.ok(lineText.includes('เงินอุดหนุน (2 รายการ): 5,150.00 บาท'));
  assert.ok(lineText.includes('ยังไม่ผูกโครงการ'));
});

test('syncPendingYear clears selection on fiscal year change and prunes newly-paid items', () => {
  upgrades.clearPendingSelection();
  upgrades.syncPendingYear(4, SAMPLE_PROC);
  upgrades.togglePendingSelect('i2', true);
  upgrades.togglePendingSelect('i4', true);
  assert.equal(upgrades.isPendingSelected('i2'), true);

  // Mark i2 as paid -> syncPendingYear should prune i2 while keeping i4
  const updated = SAMPLE_PROC.map(x => x.id === 'i2' ? { ...x, withdraw_status: 'เบิกแล้ว' } : x);
  upgrades.syncPendingYear(4, updated);
  assert.equal(upgrades.isPendingSelected('i2'), false);
  assert.equal(upgrades.isPendingSelected('i4'), true);

  // Switch fiscal year -> clears all
  upgrades.syncPendingYear(5, updated);
  assert.equal(upgrades.isPendingSelected('i4'), false);
});
