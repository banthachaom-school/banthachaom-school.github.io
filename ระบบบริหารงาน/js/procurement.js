// =====================================================================
// PROCUREMENT
// =====================================================================

let procurementFormSnapshot;
let procurementFormYear = null;
let procurementSaving = false;

// คืน true ถ้า dateStr อยู่ในช่วงปีที่เลือก
function inYearRange(dateStr, yearType, yearBE) {
  if (!dateStr || !yearType || !yearBE) return true;
  const d = new Date(dateStr);
  if (isNaN(d)) return true;
  const ce = yearBE - 543;
  let start, end;
  if (yearType === 'การศึกษา') {
    // ปีการศึกษา: 1 พ.ค. CE → 30 เม.ย. CE+1
    start = new Date(ce, 4, 1);
    end   = new Date(ce + 1, 3, 30, 23, 59, 59);
  } else if (yearType === 'งบประมาณ') {
    // ปีงบประมาณ: 1 ต.ค. CE-1 → 30 ก.ย. CE
    start = new Date(ce - 1, 9, 1);
    end   = new Date(ce, 8, 30, 23, 59, 59);
  } else {
    // ปีปฏิทิน: 1 ม.ค. CE → 31 ธ.ค. CE
    start = new Date(ce, 0, 1);
    end   = new Date(ce, 11, 31, 23, 59, 59);
  }
  return d >= start && d <= end;
}

// คำนวณ BE year ของ date ตาม yearType
function dateToBeYear(dateStr, yearType) {
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  const ce = d.getFullYear();
  const m  = d.getMonth(); // 0-indexed
  if (yearType === 'การศึกษา') return m >= 4 ? ce + 543 : ce + 542; // พ.ค.(4) เป็นต้นไป = ปีใหม่
  if (yearType === 'งบประมาณ') return m >= 9 ? ce + 544 : ce + 543;
  return ce + 543; // ปฏิทิน
}

// สร้าง options ปีใน dropdown proc-fyear
function populateProcYears() {
  const sel = document.getElementById('proc-fyear');
  if (!sel || !PROC_YEAR_TYPE) return;
  const beYears = new Set();
  PROC.forEach(i => { if (i.report_date) { const y = dateToBeYear(i.report_date, PROC_YEAR_TYPE); if (y) beYears.add(y); } });
  if (CYbe) beYears.add(CYbe);
  const sorted = Array.from(beYears).sort((a, b) => b - a);
  sel.innerHTML = sorted.map(y => `<option value="${y}">${y}</option>`).join('');
  // default = ปีปัจจุบัน
  const defYear = beYears.has(CYbe) ? CYbe : sorted[0];
  sel.value = defYear || '';
  PROC_YEAR_VAL = parseInt(sel.value) || 0;
}

function fillProjSelects(){
  const formSel = document.getElementById('pProject');
  const filterSel = document.getElementById('proc-fproject');
  const yearProjects = PROJECTS.filter(p=>String(p.year_id)===String(CY));
  function resetSelect(sel, firstLabel, requireChoice){
    sel.replaceChildren();
    const first = document.createElement('option');
    first.value = '';
    first.textContent = firstLabel;
    first.disabled = Boolean(requireChoice);
    first.selected = true;
    sel.appendChild(first);
    yearProjects.forEach(function(p){
      const option = document.createElement('option');
      option.value = p.id;
      option.textContent = p.name;
      sel.appendChild(option);
    });
  }
  const selectedProject = formSel.value;
  resetSelect(formSel, yearProjects.length?'— กรุณาเลือก —':'— ยังไม่มีโครงการในปีงบประมาณนี้ —', true);
  if(procurementFormYear!==null && procurementFormYear===CY &&
     Array.from(formSel.options).some(option=>option.value===selectedProject)){
    formSel.value=selectedProject;
  }
  resetSelect(filterSel, 'โครงการทั้งหมด', false);
}

function getFilteredProc(){
  const q=(document.getElementById('proc-search').value||'').toLowerCase();
  const ft=document.getElementById('proc-ftype').value;
  const fs=document.getElementById('proc-fstatus').value;
  const fp=document.getElementById('proc-fproject').value;
  return PROC.filter(i=>{
    if(PROC_TAB!=='all'&&i.type!==PROC_TAB) return false;
    if(ft&&i.type!==ft) return false;
    if(fs&&i.withdraw_status!==fs) return false;
    if(fp&&i.project_id!==fp) return false;
    if(PROC_YEAR_TYPE&&PROC_YEAR_VAL&&!inYearRange(i.report_date,PROC_YEAR_TYPE,PROC_YEAR_VAL)) return false;
    if(q&&!i.title.toLowerCase().includes(q)&&!(i.person||'').toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderProc(){
  const rows=getFilteredProc();
  const dc=rows.filter(i=>i.withdraw_status==='เบิกแล้ว').length;
  const pc=rows.filter(i=>i.withdraw_status==='ยังไม่เบิก').length;
  // stat cards ใช้ PROC ทั้งหมด ไม่ใช่ filtered
  const allSum=a=>a.reduce((s,i)=>s+Number(i.amount||0),0);
  document.getElementById('proc-stat-count').textContent = PROC.length;
  document.getElementById('proc-stat-count-sub').textContent = `ซื้อ ${PROC.filter(i=>i.type==='จัดซื้อ').length} / จ้าง ${PROC.filter(i=>i.type==='จัดจ้าง').length}`;
  document.getElementById('proc-stat-total').textContent = numFull(allSum(PROC));
  document.getElementById('proc-stat-done').textContent  = numFull(allSum(PROC.filter(i=>i.withdraw_status==='เบิกแล้ว')));
  document.getElementById('proc-stat-pend').textContent  = numFull(allSum(PROC.filter(i=>i.withdraw_status==='ยังไม่เบิก')));
  // Stage 13D: สรุปวงเงินแยกจัดซื้อ/จัดจ้าง — สำหรับผู้ไม่มีสิทธิ์แก้ไขหน้าพัสดุ
  document.getElementById('proc-stat-buy-total').textContent  = numFull(allSum(PROC.filter(i=>i.type==='จัดซื้อ')));
  document.getElementById('proc-stat-hire-total').textContent = numFull(allSum(PROC.filter(i=>i.type==='จัดจ้าง')));

  const tbody=document.getElementById('proc-tbody');
  const tfoot=document.getElementById('proc-tfoot');

  if(typeof BudgetUpgrades!=='undefined'){
    BudgetUpgrades.syncPendingYear(CY, PROC);
  }

  if(!rows.length){
    document.getElementById('proc-info').textContent='ไม่พบข้อมูล';
    document.getElementById('proc-mg').textContent=`✓ เบิกแล้ว 0`;
    document.getElementById('proc-ma').textContent=`⏳ รอ 0`;
    tbody.innerHTML='<tr><td colspan="12" class="no-data">ไม่พบข้อมูล</td></tr>';
    tfoot.innerHTML='';
    if(typeof BudgetUpgrades!=='undefined'){
      BudgetUpgrades.renderWithdrawBasketInto(document.getElementById('proc-withdraw-basket'), CYbe, PROC, [], {
        onChange: renderProc,
        canEditProc: canEditModule('procurement'),
        canWithdraw: function(it){ return canEdit(it.projects?.teacher_name) || canEditModule('procurement') || canEditModule('finance'); }
      });
      BudgetUpgrades.renderProcurementMobileCards(document.getElementById('proc-mobile-cards'), [], renderProc);
    }
    renderProcPagination(0, 0);
    return;
  }

  // Pagination
  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  if(PROC_PAGE > totalPages) PROC_PAGE = totalPages;
  if(PROC_PAGE < 1) PROC_PAGE = 1;
  const start = (PROC_PAGE - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);

  document.getElementById('proc-info').textContent=`แสดง ${start+1}–${start+pageRows.length} จาก ${rows.length} รายการ`;
  document.getElementById('proc-mg').textContent=`✓ เบิกแล้ว ${dc}`;
  document.getElementById('proc-ma').textContent=`⏳ รอ ${pc}`;

  const sum=a=>a.reduce((s,i)=>s+Number(i.amount||0),0);
  tbody.innerHTML=pageRows.map(i=>{
    const isDone=i.withdraw_status==='เบิกแล้ว';
    const isPicked=(!isDone && typeof BudgetUpgrades!=='undefined' && BudgetUpgrades.isPendingSelected(i.id));
    const docStatus=(typeof BudgetUpgrades!=='undefined')?BudgetUpgrades.evaluateDocReadiness(i):null;
    const docTag=docStatus?`<div class="bu-doc-inline ${docStatus.ready?'bu-doc-ok':'bu-doc-warn'}">${docStatus.ready?'✓ ':'⚠ '}${escHtml(docStatus.label)}</div>`:'';
    const chkCell=!isDone
      ? `<td class="bu-chk-cell"><input type="checkbox" class="bu-chk" data-proc-pick="${escHtml(i.id)}"${isPicked?' checked':''} aria-label="เลือกส่งเบิก จ.${escHtml(i.seq)}"></td>`
      : `<td class="bu-chk-cell"><span class="bu-chk-done" title="เบิกจ่ายแล้ว">✓</span></td>`;
    return`<tr${isPicked?' class="bu-row-picked"':''}>
      ${chkCell}
      <td style="font-family:var(--mono);font-size:12px;color:var(--muted)">จ.${escHtml(i.seq)}</td>
      <td><span class="badge ${i.type==='จัดซื้อ'?'b-buy':'b-hire'}">${escHtml(i.type)}</span></td>
      <td class="ink" style="max-width:220px">${escHtml(i.title)}${docTag}</td>
      <td style="font-size:12px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(i.projects?.name||'—')}</td>
      <td>${escHtml(i.person||'—')}</td>
      <td style="font-size:12px;color:var(--muted)">${escHtml(i.budget_source||'—')}</td>
      <td style="font-family:var(--mono);font-size:11px">${escHtml(fmtDate(i.report_date))}</td>
      <td class="r">${fmt(i.amount)}</td>
      <td><button type="button" class="st-btn ${isDone?'st-done':'st-pend'} admin-only" data-proc-action="toggle" data-id="${escHtml(i.id)}"><span class="st-dot ${isDone?'sd-done':'sd-pend'}"></span>${isDone?'เบิกแล้ว':'รอเบิก'}</button></td>
      <td style="font-family:var(--mono);font-size:11px;color:var(--muted)">${escHtml(i.withdraw_no||'—')}</td>
      <td><div class="act-group">
        <button type="button" class="act-btn admin-only" data-proc-action="edit" data-id="${escHtml(i.id)}">✏️</button>
        <button type="button" class="act-btn del admin-only" data-proc-action="delete" data-id="${escHtml(i.id)}">🗑️</button>
        ${(canEdit(i.projects?.teacher_name) || canEditModule('procurement')) ? `<button type="button" class="act-btn admin-only" data-proc-action="detail" data-id="${escHtml(i.id)}" title="กรอกเอกสาร">📄</button>` : ''}
      </div></td>
    </tr>`;
  }).join('');
  tbody.querySelectorAll('[data-proc-action]').forEach(function(btn){
    btn.addEventListener('click', function(){
      const item = PROC.find(function(i){ return String(i.id)===btn.dataset.id; });
      if(!item) return;
      if(btn.dataset.procAction==='toggle') toggleStatus(item.id, item.withdraw_status);
      if(btn.dataset.procAction==='edit') editProc(item.id);
      if(btn.dataset.procAction==='delete') askDel('proc', item.id, item.title);
      if(btn.dataset.procAction==='detail') openDetailForm(item.id);
    });
  });
  tbody.querySelectorAll('[data-proc-pick]').forEach(function(chk){
    chk.addEventListener('change', function(){
      if(typeof BudgetUpgrades!=='undefined'){
        BudgetUpgrades.togglePendingSelect(chk.dataset.procPick, chk.checked);
        renderProc();
      }
    });
  });
  const pageChk = document.getElementById('proc-chk-page');
  if(pageChk && typeof BudgetUpgrades!=='undefined'){
    const pageUnpaid = pageRows.filter(function(i){ return i.withdraw_status !== 'เบิกแล้ว'; });
    pageChk.disabled = pageUnpaid.length === 0;
    pageChk.checked = pageUnpaid.length > 0 && pageUnpaid.every(function(i){ return BudgetUpgrades.isPendingSelected(i.id); });
    pageChk.onchange = function(){
      pageUnpaid.forEach(function(i){ BudgetUpgrades.togglePendingSelect(i.id, pageChk.checked); });
      renderProc();
    };
  }
  if(typeof BudgetUpgrades!=='undefined'){
    BudgetUpgrades.renderHealthBannerInto(document.getElementById('proc-health-banner'), PROJECTS, PROC);
    BudgetUpgrades.renderWithdrawBasketInto(document.getElementById('proc-withdraw-basket'), CYbe, PROC, rows, {
      onChange: renderProc,
      canEditProc: canEditModule('procurement'),
      canWithdraw: function(it){ return canEdit(it.projects?.teacher_name) || canEditModule('procurement') || canEditModule('finance'); }
    });
    BudgetUpgrades.renderProcurementMobileCards(document.getElementById('proc-mobile-cards'), pageRows, renderProc);
  }

  const ta=sum(rows), da=sum(rows.filter(i=>i.withdraw_status==='เบิกแล้ว')), pa=sum(rows.filter(i=>i.withdraw_status==='ยังไม่เบิก'));
  tfoot.innerHTML=`<tr class="sum-row">
    <td colspan="8"><strong>รวม ${rows.length} รายการ</strong></td>
    <td class="r"><strong>${fmt(ta)}</strong></td>
    <td colspan="3"><span style="color:var(--up);font-family:var(--mono);font-size:11px">✓ ${fmt(da)}</span> <span style="color:var(--muted)">·</span> <span style="color:var(--arc);font-family:var(--mono);font-size:11px">⏳ ${fmt(pa)}</span></td>
  </tr>`;

  renderProcPagination(PROC_PAGE, totalPages);
}

function renderProcPagination(page, total){
  const el = document.getElementById('proc-pagination');
  if(!el) return;
  if(total <= 1){ el.innerHTML=''; return; }
  el.innerHTML = paginationHTML(page, total);
  el.querySelectorAll('[data-page]').forEach(function(btn){
    btn.addEventListener('click', function(){ goProcPage(Number(btn.dataset.page)); });
  });
}

function goProcPage(n){
  PROC_PAGE = n;
  renderProc();
  document.querySelector('.page.active')?.scrollIntoView({behavior:'smooth', block:'start'});
}

// ---- fund category matching ----
function matchFundCategory(src){
  if(!src||!FUND_CATEGORIES.length) return null;
  const s=src.toLowerCase().replace(/\s/g,'');
  if(s.includes('พัฒนาผู้เรียน')||s.includes('กิจกรรมพัฒนา'))
    return (FUND_CATEGORIES.find(c=>c.code==='activity')||{}).id||null;
  if(s.includes('อาหารกลางวัน'))
    return (FUND_CATEGORIES.find(c=>c.code==='lunch')||{}).id||null;
  if(s.includes('ลูกเสือสำรอง'))
    return (FUND_CATEGORIES.find(c=>c.code==='scout-project')||{}).id||null;
  if(s.includes('ลูกเสือ'))
    return (FUND_CATEGORIES.find(c=>c.code==='scout')||{}).id||null;
  if(s.includes('หนังสือ'))
    return (FUND_CATEGORIES.find(c=>c.code==='textbook')||{}).id||null;
  if(s.includes('อุดหนุน')||s.includes('รายหัว'))
    return (FUND_CATEGORIES.find(c=>c.code==='per-head')||{}).id||null;
  for(const cat of FUND_CATEGORIES){
    if(cat.name.toLowerCase().includes(src.toLowerCase())) return cat.id;
  }
  return null;
}

async function createWithdrawTransaction(item){
  await RPC('fn_save_finance_transaction', {
    p_id: null, ...currentAuthParams(),
    p_year_id: CY,
    p_fund_category_id: matchFundCategory(item.budget_source),
    p_project_id: item.project_id||null,
    p_procurement_id: item.id,
    p_transaction_date: new Date().toISOString().split('T')[0],
    p_transaction_type: 'จ่าย',
    p_holding_type: 'เงินฝากธนาคาร',
    p_document_no: item.withdraw_no||null,
    p_description: item.title,
    p_amount: item.amount,
    p_remark: null
  });
  FINANCE_LOADED=false;
}

async function deleteWithdrawTransaction(procId){
  await RPC('fn_delete_finance_by_procurement', { p_procurement_id: procId, ...currentAuthParams(), p_type: 'จ่าย' });
  FINANCE_LOADED=false;
}

// status toggle
async function toggleStatus(id, current){
  if(!adminGuard()) return;
  if(!canEditModule('procurement')){ appNotify('คุณไม่มีสิทธิ์แก้ไขหน้าพัสดุ'); return; }
  const newStatus = current==='เบิกแล้ว'?'ยังไม่เบิก':'เบิกแล้ว';
  try{
    if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
      const item=PROC.find(row=>row.id===id&&String(row.year_id)===String(CY));
      if(!item||item.withdraw_status!==current) throw new Error('กรุณาโหลดรายการพัสดุล่าสุด');
      if(current!=='เบิกแล้ว'){
        if(!item.project_id){
          appNotify('รายการนี้ยังไม่ได้ผูกโครงการ กรุณาเลือกโครงการในฟอร์มแก้ไข บันทึก แล้วกดเบิกอีกครั้ง');
          editProc(item.id);
          document.getElementById('pProject').focus();
          return;
        }
        openBudgetWithdrawal(item);
        return;
      }
      const expense=await BudgetActions.expenseFor(item);
      if(!confirm('ยกเลิกเบิกและนำรายจ่ายเลขที่ '+expense.document_no+' ออกจากยอดปัจจุบันหรือไม่?')) return;
      await BudgetActions.write('unwithdraw',{...BudgetActions.references(item,expense),project_id:item.project_id});
      FINANCE_LOADED=false;
      await loadAll();
      return;
    }
    await RPC('fn_set_procurement_status', { p_id: id, ...currentAuthParams(), p_status: newStatus });
    const item = PROC.find(i=>i.id===id);
    if(item){
      item.withdraw_status = newStatus;
      if(newStatus==='เบิกแล้ว') await createWithdrawTransaction(item);
      else await deleteWithdrawTransaction(id);
    }
    renderProc(); renderDashboard(); renderProjGrid();
    // อัป project detail ถ้ากำลังเปิดอยู่
    if(ACTIVE_PROJ_ID){
      const detailItems = PROC.filter(i=>i.project_id===ACTIVE_PROJ_ID);
      renderProjDetailItems(detailItems);
    }
  }catch(e){ appNotify('อัปเดตไม่ได้: '+e.message); }
}

// proc form
function nextSeq(type){ const nums=PROC.filter(i=>i.type===type).map(i=>i.seq||0); return nums.length?Math.max(...nums)+1:1; }
function suggestProcSeq(){ if(!document.getElementById('procEditId').value) document.getElementById('pSeq').value=nextSeq(document.getElementById('pType').value); }
function setProcurementEditControls(item){
  const paid=item?.withdraw_status==='เบิกแล้ว';
  document.getElementById('pStatus').disabled=Boolean(item);
  for(const id of ['pSeq','pType','pProject','pBudgetSrc','pAmount']){
    document.getElementById(id).disabled=paid;
  }
  document.getElementById('pWithdrawNo').disabled=Boolean(item);
  document.getElementById('procEditPaymentHelp').hidden=!item;
}
function openProcForm(){
  procurementFormYear=CY;
  procurementFormSnapshot=null;
  document.getElementById('procFormYear').textContent='ปีงบประมาณ '+CYbe;
  setProcurementEditControls(null);
  document.getElementById('procEditId').value='';
  ['pTitle','pPerson','pDate','pAmount','pWithdrawNo','pRemark'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('pType').value='จัดซื้อ';
  document.getElementById('pProject').value='';
  document.getElementById('pBudgetSrc').value='';
  document.getElementById('pStatus').value='ยังไม่เบิก';
  document.getElementById('pSeq').value=nextSeq('จัดซื้อ');
  document.getElementById('procFormTitle').textContent='เพิ่มรายการ';
  toggleWD();
  document.getElementById('procOverlay').classList.add('open');
}
function closeProcForm(){
  procurementFormYear=null;
  procurementFormSnapshot=null;
  document.getElementById('procOverlay').classList.remove('open');
}
function toggleWD(){
  const paid=document.getElementById('pStatus').value==='เบิกแล้ว';
  document.getElementById('withdrawGroup').style.opacity=paid?'1':'0.4';
  document.getElementById('pWithdrawNo').disabled=!paid||Boolean(document.getElementById('procEditId').value);
}
function editProc(id){
  const i=PROC.find(x=>x.id===id); if(!i)return;
  procurementFormYear=CY;
  procurementFormSnapshot={...i};
  document.getElementById('procFormYear').textContent='ปีงบประมาณ '+CYbe;
  document.getElementById('procEditId').value=id;
  document.getElementById('pSeq').value=i.seq||'';
  document.getElementById('pType').value=i.type;
  document.getElementById('pTitle').value=i.title;
  document.getElementById('pProject').value=i.project_id||'';
  document.getElementById('pPerson').value=i.person||'';
  document.getElementById('pBudgetSrc').value=i.budget_source||'';
  document.getElementById('pDate').value=i.report_date||'';
  document.getElementById('pAmount').value=i.amount||'';
  document.getElementById('pStatus').value=i.withdraw_status;
  document.getElementById('pWithdrawNo').value=i.withdraw_no||'';
  document.getElementById('pRemark').value=i.remark||'';
  document.getElementById('procFormTitle').textContent='แก้ไขรายการ';
  setProcurementEditControls(i);
  toggleWD();
  document.getElementById('procOverlay').classList.add('open');
}
async function saveProcItem(){
  if(procurementSaving) return;
  if(!adminGuard()) return;
  if(!canEditModule('procurement')){ appNotify('คุณไม่มีสิทธิ์แก้ไขหน้าพัสดุ'); return; }
  if(procurementFormYear===null || procurementFormYear!==CY){
    appNotify('ปีงบประมาณเปลี่ยนแล้ว กรุณาเปิดฟอร์มใหม่ก่อนบันทึก');
    return;
  }
  const title=document.getElementById('pTitle').value.trim();
  if(!title){appNotify('กรุณาระบุชื่อรายการ');return}
  const eid=document.getElementById('procEditId').value;
  const original=eid?PROC.find(item=>String(item.id)===eid&&String(item.year_id)===String(CY)):null;
  if(eid&&!original){ appNotify('ไม่พบรายการในปีงบที่เลือก กรุณาโหลดข้อมูลแล้วเปิดฟอร์มใหม่'); return; }
  const paid=original?.withdraw_status==='เบิกแล้ว';
  const seqInput=document.getElementById('pSeq');
  const seq=paid?original.seq:Number(seqInput.value);
  if(!paid&&(!/^\d+$/.test(seqInput.value)||seq<1||seq>2147483647)){
    appNotify('กรุณาระบุลำดับที่เป็นจำนวนเต็มบวก');
    seqInput.focus();
    return;
  }
  // A paid historical record may have an old project or funding label absent from today's options.
  const projVal=paid?original.project_id:document.getElementById('pProject').value;
  if(!projVal&&!paid){
    appNotify('กรุณาเลือกโครงการ/งาน/กิจกรรมก่อนบันทึก');
    document.getElementById('pProject').focus();
    return;
  }
  if(!paid && !PROJECTS.some(project=>String(project.id)===String(projVal) &&
      String(project.year_id)===String(procurementFormYear))){
    appNotify('โครงการไม่อยู่ในปีงบประมาณของฟอร์ม กรุณาเลือกใหม่');
    document.getElementById('pProject').focus();
    return;
  }
  const newStatus=document.getElementById('pStatus').value;
  if(original&&newStatus!==original.withdraw_status){
    appNotify('การเปลี่ยนสถานะเบิกจ่ายต้องตรวจรายการการเงินที่เชื่อมไว้ กรุณาใช้ขั้นตอนเบิกจ่าย');
    return;
  }
  const typeVal=paid?original.type:document.getElementById('pType').value;
  const amountInput=document.getElementById('pAmount');
  const amountText=amountInput.value;
  if(!paid&&(amountInput.validity?.badInput||
      (amountText!==''&&(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amountText)||Number(amountText)>=1e12)))){
    appNotify('กรุณาระบุวงเงินตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง และไม่เกิน 999,999,999,999.99 บาท');
    amountInput.focus();
    return;
  }
  const dateInput=document.getElementById('pDate');
  if(dateInput.validity?.badInput){
    appNotify('กรุณาตรวจวันที่รายงานขอซื้อ/จ้าง');
    dateInput.focus();
    return;
  }
  // "ลำดับที่" (seq) ตอนนี้คือเลขที่เอกสารทางการตรงๆ (ดู getNextDocNumber, แก้ 2026-07-09 ตามที่ Pam
  // ยืนยัน) — ถ้าซ้ำกันภายใน type+ปีเดียวกัน จะได้เอกสารราชการ 2 ชุดเลขที่เดียวกัน ต้องกันตั้งแต่ตรงนี้
  // ก่อนเขียน DB ไม่ใช่ปล่อยไปเจอตอนพิมพ์เอกสารทีหลัง
  const dupe = PROC.find(function(i){ return i.type===typeVal && i.seq===seq && String(i.id)!==String(eid); });
  if(dupe){ appNotify('ลำดับที่ '+seq+' ('+typeVal+') ถูกใช้ไปแล้วกับรายการ "'+dupe.title+'" — เลขนี้จะกลายเป็นเลขที่เอกสารราชการ กรุณาระบุลำดับที่อื่น'); return; }
  const body={
    year_id:procurementFormYear, seq, type:typeVal, title,
    project_id:projVal,
    person:document.getElementById('pPerson').value.trim(),
    budget_source:paid?original.budget_source:document.getElementById('pBudgetSrc').value,
    report_date:dateInput.value||null,
    amount:paid?original.amount:Number(amountText),
    withdraw_status:newStatus,
    withdraw_no:original?original.withdraw_no:
      (newStatus==='เบิกแล้ว'?document.getElementById('pWithdrawNo').value.trim()||null:null),
    remark:document.getElementById('pRemark').value.trim()||null
  };
  procurementSaving = true;
  show('loadingOverlay','flex');
  try{
    const rpcParams = {
      ...currentAuthParams(),
      p_year_id: body.year_id, p_seq: body.seq, p_type: body.type, p_title: body.title,
      p_project_id: body.project_id, p_person: body.person, p_budget_source: body.budget_source,
      p_report_date: body.report_date, p_amount: body.amount, p_withdraw_status: body.withdraw_status,
      p_withdraw_no: body.withdraw_no, p_remark: body.remark
    };
    if(eid){
      if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
        const snapshot=procurementFormSnapshot;
        if(!snapshot||String(snapshot.id)!==String(eid)||snapshot.updated_at!==original.updated_at){
          throw new Error('ข้อมูลรายการเปลี่ยนแล้ว กรุณาโหลดล่าสุดและเปิดฟอร์มใหม่');
        }
        const {year_id,withdraw_status,withdraw_no,...pending}=body;
        await BudgetActions.procurementGeneral('edit',year_id,{
          id:eid,version:snapshot.updated_at,
          ...(paid?{title:body.title,person:body.person,report_date:body.report_date,remark:body.remark}:pending)
        });
      } else {
        // A descriptive edit must preserve the original payment date, reference, and ledger row.
        await RPC('fn_save_procurement_item', { p_id: eid, ...rpcParams });
      }
    } else {
      if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
        if(newStatus==='เบิกแล้ว'){
          if(!body.withdraw_no){
            document.getElementById('pWithdrawNo')?.focus();
            throw new Error('กรุณาระบุเลขที่ใบเบิกเมื่อตั้งสถานะเป็น เบิกแล้ว (หรือเลือกเป็น ยังไม่เบิก ก่อน)');
          }
          const fund=matchFundCategory(body.budget_source);
          if(!fund) throw new Error('ระบุหมวดเงินไม่ได้ กรุณาบันทึกเป็นรอเบิกก่อนเลือกหมวดเงินในฟอร์มเบิก');
          const paidOn=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
          const {year_id,withdraw_status,withdraw_no,amount,...purchase}=body;
          await BudgetActions.write('create_paid',{
            year_id,project_id:purchase.project_id,purchase,date:paidOn,amount,fund_id:fund,
            holding:'เงินฝากธนาคาร',document:withdraw_no,description:purchase.title
          });
          FINANCE_LOADED=false;
        } else {
          const {year_id,...pending}=body;
          await BudgetActions.importPending(year_id,[pending]);
        }
      } else {
        // RPC คืนแถวเดียว (ไม่ใช่ array แบบ POST เดิม)
        const created = await RPC('fn_save_procurement_item', { p_id: null, ...rpcParams });
        if(newStatus==='เบิกแล้ว' && created && created.id){
          await createWithdrawTransaction({...body, id:created.id});
        }
      }
    }
    await loadAll(); closeProcForm();
  }catch(e){
    hide('loadingOverlay');
    // DB มี UNIQUE (year_id, type, seq) กันไว้ชั้นนอกสุด (migration 2026-07-09) เผื่อ guard ข้างบน
    // (เช็คจาก PROC ใน memory) พลาดเพราะ race condition — 2 คนกรอกพร้อมกันเห็น PROC คนละ snapshot
    // ผ่าน guard ได้ทั้งคู่ ต้องดัก error จาก DB ตรงนี้ด้วย ไม่ใช่โชว์ raw Postgres error ให้ผู้ใช้งง
    if(String(e.message||'').indexOf('procurement_items_year_type_seq_uniq') >= 0){
      appNotify('ลำดับที่ '+seq+' ('+typeVal+') ถูกใช้ไปแล้ว (มีคนบันทึกลำดับที่นี้ไปพร้อมกัน) กรุณาเปิดฟอร์มใหม่แล้วระบุลำดับที่อื่น');
    } else if(String(e.message||'').includes('procurement_items_project_id_fkey')){
      appNotify('โครงการไม่อยู่ในปีงบประมาณของรายการ กรุณาโหลดข้อมูลและเลือกใหม่');
    } else if(String(e.message||'').includes('procurement_state_changed')){
      appNotify('สถานะการเบิกหรือปีงบประมาณเปลี่ยนแล้ว กรุณาโหลดข้อมูลและเปิดรายการใหม่ก่อนแก้ไข');
    } else if(String(e.message||'').includes('procurement_item_not_found')){
      appNotify('ไม่พบรายการพัสดุนี้แล้ว กรุณาโหลดข้อมูลใหม่');
    } else {
      appNotify('บันทึกไม่ได้: '+(typeof friendlyBudgetError==='function'?friendlyBudgetError(e):e.message));
    }
  }finally{
    procurementSaving = false;
  }
}
