// =====================================================================
// DASHBOARD
// =====================================================================
function renderDashboard(){
  document.getElementById('dbYear').textContent = CYbe||'—';
  const totalBudget = PROJECTS.reduce((s,p)=>s+Number(p.budget_amount||0),0);
  const totalDone = PROC.filter(i=>i.withdraw_status==='เบิกแล้ว');
  const totalPend = PROC.filter(i=>i.withdraw_status==='ยังไม่เบิก');
  document.getElementById('db-projects').textContent = PROJECTS.length;
  document.getElementById('db-projects-sub').textContent = `งบรวม ${numFull(totalBudget)} บาท`;
  document.getElementById('db-budget').textContent = numFull(totalBudget);
  document.getElementById('db-items').textContent = PROC.length;
  document.getElementById('db-items-sub').textContent = `ซื้อ ${PROC.filter(i=>i.type==='จัดซื้อ').length} / จ้าง ${PROC.filter(i=>i.type==='จัดจ้าง').length}`;
  document.getElementById('db-done').textContent = totalDone.length;
  document.getElementById('db-done-sub').textContent = numFull(totalDone.reduce((s,i)=>s+Number(i.amount||0),0))+' บาท';
  document.getElementById('db-pend').textContent = totalPend.length;
  document.getElementById('db-pend-sub').textContent = numFull(totalPend.reduce((s,i)=>s+Number(i.amount||0),0))+' บาท';

  // Finance summary stats
  if(FINANCE_BALANCES.length){
    const finIn  = FINANCE_BALANCES.reduce((s,i)=>s+Number(i.total_in ||0),0);
    const finOut = FINANCE_BALANCES.reduce((s,i)=>s+Number(i.total_out||0),0);
    const finBal = FINANCE_BALANCES.reduce((s,i)=>s+Number(i.balance  ||0),0);
    var finInEl  = document.getElementById('db-fin-in');
    var finOutEl = document.getElementById('db-fin-out');
    var finBalEl = document.getElementById('db-fin-balance');
    if(finInEl)  finInEl.textContent  = numFull(finIn);
    if(finOutEl) finOutEl.textContent = numFull(finOut);
    if(finBalEl){ finBalEl.textContent = numFull(finBal); finBalEl.style.color = finBal<0?'var(--signal)':'var(--up)'; }
    var finSep = document.getElementById('db-finance-sep');
    var finRow = document.getElementById('db-finance-row');
    if(finSep) finSep.style.display='';
    if(finRow) finRow.style.display='';
  } else {
    var finSep = document.getElementById('db-finance-sep');
    var finRow = document.getElementById('db-finance-row');
    if(finSep) finSep.style.display='none';
    if(finRow) finRow.style.display='none';
  }

  // project summary table — ใช้ PROC โดยตรง (sync กับ state และสอดคล้องกับหน้าโครงการ: นับเบิกแล้ว + แสดงรอเบิกแยก)
  const rows = PROJECTS.map(p=>{
    const projProc = PROC.filter(i=>i.project_id===p.id);
    const paid = projProc.filter(i=>i.withdraw_status==='เบิกแล้ว').reduce((a,i)=>a+Number(i.amount||0),0);
    const pend = projProc.filter(i=>i.withdraw_status!=='เบิกแล้ว').reduce((a,i)=>a+Number(i.amount||0),0);
    const remain = Number(p.budget_amount||0)-paid;
    const pct = p.budget_amount>0?Math.min(paid/p.budget_amount*100,100):0;
    const over = remain<0;
    return `<tr>
      <td class="ink">${escHtml(p.name)}</td>
      <td>${escHtml(p.teacher_name||'—')}</td>
      <td class="r">${fmt(p.budget_amount)}</td>
      <td class="r">${fmt(paid)}${pend>0?`<div style="font-size:11px;color:var(--arc)">+ รอเบิก ${fmt(pend)}</div>`:''}</td>
      <td class="r" style="color:${over?'var(--signal)':'var(--up)'}">${fmt(remain)}</td>
      <td>
        <div style="width:80px;height:4px;background:rgba(20,20,19,.1);border-radius:4px">
          <div style="height:100%;border-radius:4px;background:${over?'var(--signal)':'var(--ink)'};width:${pct}%"></div>
        </div>
      </td>
    </tr>`;
  }).join('');
  document.getElementById('db-proj-table').innerHTML = `
    <div class="table-card" style="margin-top:12px">
      <table>
        <thead><tr>
          <th>โครงการ</th><th>ผู้รับผิดชอบ</th>
          <th class="r">งบประมาณ</th><th class="r">เบิกแล้ว</th>
          <th class="r">คงเหลือ</th><th>%</th>
        </tr></thead>
        <tbody>${rows||'<tr><td colspan="6" class="no-data">ยังไม่มีข้อมูลโครงการ</td></tr>'}</tbody>
      </table>
    </div>`;
  if(typeof BudgetUpgrades!=='undefined'){
    BudgetUpgrades.renderHealthBannerInto(document.getElementById('db-health-banner'), PROJECTS, PROC);
    BudgetUpgrades.renderExecutiveSummaryInto(document.getElementById('db-exec-summary'), CYbe, PROJECTS, PROC);
  }
}
