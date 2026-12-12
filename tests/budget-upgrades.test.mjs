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

test('computeAcademicYearSummary matches projects across 2 fiscal years and filters Term 1 vs Term 2 dates', () => {
  const proj2569 = [
    { id: 'p69-1', name: 'โครงการพัฒนาคุณภาพผู้เรียน ปี 2569', teacher_name: 'ครูเอ', budget_amount: 45000 },
  ];
  const proc2569 = [
    // Feb 2026 -> belongs to Academic Year 2568 Term 2, MUST be excluded from Academic Year 2569!
    { id: 'x0', project_id: 'p69-1', amount: 5000, withdraw_status: 'เบิกแล้ว', report_date: '2026-02-10' },
    // Jun 2026 -> Academic Year 2569 Term 1 (included)
    { id: 'x1', project_id: 'p69-1', amount: 18000, withdraw_status: 'เบิกแล้ว', report_date: '2026-06-15' },
    // Undated in Y1
    { id: 'x2', project_id: 'p69-1', amount: 2000, withdraw_status: 'ยังไม่เบิก', report_date: null },
  ];
  const proj2570 = [
    { id: 'p70-1', name: 'โครงการพัฒนาคุณภาพผู้เรียน', teacher_name: 'ครูเอ', budget_amount: 25000 },
  ];
  const proc2570 = [
    // Dec 2026 -> Academic Year 2569 Term 2 (included)
    { id: 'x3', project_id: 'p70-1', amount: 12000, withdraw_status: 'เบิกแล้ว', report_date: '2026-12-05' },
    // Jun 2027 -> Academic Year 2570 Term 1, MUST be excluded!
    { id: 'x4', project_id: 'p70-1', amount: 9000, withdraw_status: 'เบิกแล้ว', report_date: '2027-06-01' },
  ];

  const sumTerm1Base = upgrades.computeAcademicYearSummary(2569, proj2569, proc2569, proj2570, proc2570, { budgetMode: 'term1', includeUndated: true });
  assert.equal(sumTerm1Base.rows.length, 1);
  const r = sumTerm1Base.rows[0];
  assert.equal(r.matchStatus, 'both');
  assert.equal(r.baseBudget, 45000);
  assert.equal(r.budgetDiffWarning, true);
  assert.equal(r.t1Total, 20000); // 18000 + 2000 undated (excludes Feb 5000)
  assert.equal(r.t2Total, 12000); // Dec 12000 (excludes Jun 2027 9000)
  assert.equal(r.totalUsed, 32000);
  assert.equal(r.remaining, 13000);
  assert.equal(sumTerm1Base.totalUndated, 1);

  const sumBothBase = upgrades.computeAcademicYearSummary(2569, proj2569, proc2569, proj2570, proc2570, { budgetMode: 'sum', includeUndated: false });
  assert.equal(sumBothBase.rows[0].baseBudget, 70000);
  assert.equal(sumBothBase.rows[0].t1Total, 18000); // undated excluded
  assert.equal(sumBothBase.rows[0].remaining, 40000);

  const csv = upgrades.buildAcademicSummaryCsv(sumTerm1Base);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('สรุปงบประมาณโครงการตามปีการศึกษา 2569'));
  assert.ok(csv.includes('จับคู่ 2 ปีงบ'));
});

test('computeCarryOverCandidates computes remaining balance, flags duplicates and zero-balance items', () => {
  const prevProjects = [
    { id: 'p1', name: 'โครงการพัฒนาวิชาการ', budget_amount: 45000 },
    { id: 'p2', name: 'โครงการกีฬา', budget_amount: 10000 },
    { id: 'p3', name: 'โครงการห้องสมุด', budget_amount: 5000 },
  ];
  const prevProc = [
    { project_id: 'p1', amount: 30000, withdraw_status: 'เบิกแล้ว' },
    { project_id: 'p1', amount: 2000, withdraw_status: 'ยังไม่เบิก' },
    { project_id: 'p2', amount: 10000, withdraw_status: 'เบิกแล้ว' },
  ];
  const curProjects = [
    { id: 'n3', name: 'โครงการห้องสมุด ปี 2570', budget_amount: 5000 }, // duplicate of p3!
  ];

  const cands = upgrades.computeCarryOverCandidates(prevProjects, prevProc, curProjects, { deductPending: true });
  assert.equal(cands[0].carryAmount, 13000);
  assert.equal(cands[0].defaultChecked, true);
  assert.equal(cands[1].carryAmount, 0);
  assert.equal(cands[1].defaultChecked, false); // spent all
  assert.equal(cands[2].alreadyExists, true);
  assert.equal(cands[2].existingProject.id, 'n3');
  assert.equal(cands[0].existingProject, null);
  assert.equal(cands[2].defaultChecked, false); // duplicate

  const paidOnly = upgrades.computeCarryOverCandidates(prevProjects, prevProc, curProjects, { deductPending: false });
  assert.equal(paidOnly[0].carryAmount, 15000); // pending 2000 not deducted
});

test('inferDefaultAcademicYearBe maps Term 2 fiscal year (2570 when 2569 exists and 2571 does not) to Academic Year 2569', () => {
  const years = [{ year_be: 2570 }, { year_be: 2569 }];
  assert.equal(upgrades.inferDefaultAcademicYearBe(2570, years), 2569);
  assert.equal(upgrades.inferDefaultAcademicYearBe(2569, years), 2569);
  assert.equal(upgrades.inferDefaultAcademicYearBe(2569, [{ year_be: 2569 }]), 2569);
});
