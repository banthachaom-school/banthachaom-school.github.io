// =====================================================================
// PROJECTS
// =====================================================================
let PROJ_VIEW_MODE = 'fiscal'; // 'fiscal' | 'academic'
let PROJ_ACAD_YEAR = null;
let PROJ_LAST_CY = null;
let projAcadReqId = 0;

function syncProjViewControls(){
  const btnF = document.getElementById('projModeFiscal');
  const btnA = document.getElementById('projModeAcademic');
  const selA = document.getElementById('projAcadYearSel');
  const banner = document.getElementById('proj-acad-banner');
  const yearsSorted = (Array.isArray(YEARS) ? YEARS : []).slice().sort((a,b)=>Number(b.year_be)-Number(a.year_be));
  const defAcad = (typeof BudgetUpgrades !== 'undefined' && typeof BudgetUpgrades.inferDefaultAcademicYearBe === 'function')
    ? BudgetUpgrades.inferDefaultAcademicYearBe(CYbe, yearsSorted)
    : (Number(CYbe) || 2569);
  if (PROJ_LAST_CY !== CY || !PROJ_ACAD_YEAR) {
    PROJ_LAST_CY = CY;
    PROJ_ACAD_YEAR = defAcad;
  }
  if (btnF) {
    btnF.textContent = `📅 ปีงบประมาณ ${CYbe || '—'}`;
    btnF.classList.toggle('active', PROJ_VIEW_MODE === 'fiscal');
    btnF.setAttribute('aria-pressed', String(PROJ_VIEW_MODE === 'fiscal'));
  }
  if (btnA) {
    btnA.textContent = `🎓 ปีการศึกษา ${PROJ_ACAD_YEAR}`;
    btnA.classList.toggle('active', PROJ_VIEW_MODE === 'academic');
    btnA.setAttribute('aria-pressed', String(PROJ_VIEW_MODE === 'academic'));
  }
  if (selA) {
    selA.innerHTML = yearsSorted.map(y =>
      `<option value="${escHtml(y.year_be)}">ปีการศึกษา ${escHtml(y.year_be)} (ปีงบ ${escHtml(y.year_be)}+${escHtml(Number(y.year_be)+1)})</option>`
    ).join('');
    selA.value = String(PROJ_ACAD_YEAR);
    selA.style.display = PROJ_VIEW_MODE === 'academic' ? '' : 'none';
  }
  if (banner) banner.style.display = PROJ_VIEW_MODE === 'academic' ? '' : 'none';
}

function setProjStatCard(key, label, value, sub){
  const lblEl = document.getElementById(`proj-lbl-${key}`);
  const valEl = document.getElementById(`proj-stat-${key}`);
  const subEl = document.getElementById(`proj-sub-${key}`);
  if (lblEl) lblEl.textContent = label;
  if (valEl) valEl.textContent = value;
  if (subEl) subEl.textContent = sub;
}

async function renderProjAcademicView(){
  const el = document.getElementById('proj-grid');
  const reqId = ++projAcadReqId;
  ACTIVE_PROJ_ID = null;
  const detailEl = document.getElementById('proj-detail');
  if (detailEl) detailEl.style.display = 'none';
  if (el) {
    el.style.display = 'grid';
    el.innerHTML = '<div class="no-data">กำลังรวมยอดโครงการตลอดปีการศึกษา (เทอม 1 + เทอม 2)...</div>';
  }
  const acadBe = Number(PROJ_ACAD_YEAR) || Number(CYbe) || 2569;
  const bannerTxt = document.getElementById('proj-acad-banner-text');
  if (bannerTxt) bannerTxt.textContent = `กำลังดูมุมมองปีการศึกษา ${acadBe} (เทอม 1 ปีงบ ${acadBe} + เทอม 2 ปีงบ ${acadBe + 1}) · โหมดนำเสนอ (อ่านอย่างเดียว)`;
  setProjStatCard('count', `โครงการ (ปีการศึกษา ${acadBe})`, '…', 'กำลังโหลด');
  setProjStatCard('budget', 'งบแผนปฏิบัติการทั้งปี', '…', 'บาท');
  setProjStatCard('spent', 'ใช้ไปแล้วทั้งปีการศึกษา', '…', 'เทอม 1 + เทอม 2');
  setProjStatCard('remain', 'คงเหลือสุทธิทั้งปีการศึกษา', '…', 'บาท');
  try {
    if (typeof BudgetUpgrades === 'undefined' || typeof BudgetUpgrades.loadAcademicYearData !== 'function') {
      throw new Error('ระบบสรุปปีการศึกษายังไม่พร้อม');
    }
    const data = await BudgetUpgrades.loadAcademicYearData(acadBe);
    if (reqId !== projAcadReqId || PROJ_VIEW_MODE !== 'academic') return;
    // Stage 13D: กรองสิทธิ์ครูทั้ง 2 ปีงบประมาณก่อนรวมยอด เพื่อไม่ให้รั่วข้อมูลโครงการอื่น
    const y1Projects = (data.y1.projects || []).filter(p => canViewProject(p.teacher_name));
    const y2Projects = (data.y2.projects || []).filter(p => canViewProject(p.teacher_name));
    const sum = BudgetUpgrades.computeAcademicYearSummary(acadBe, y1Projects, data.y1.proc, y2Projects, data.y2.proc, {
      budgetMode: 'term1',
      includeUndated: true
    });
    const t1Total = sum.totals.t1Total;
    const t2Total = sum.totals.t2Total;
    setProjStatCard('count', `โครงการ (ปีการศึกษา ${acadBe})`, String(sum.rows.length), `เทอม 1 ปีงบ ${sum.fiscalY1Be} + เทอม 2 ปีงบ ${sum.fiscalY2Be}`);
    setProjStatCard('budget', 'งบแผนปฏิบัติการทั้งปี', numFull(sum.totals.baseBudget), 'บาท (ฐานงบต้นปี เทอม 1)');
    setProjStatCard('spent', 'ใช้ไปแล้วทั้งปีการศึกษา', numFull(sum.totals.totalUsed), `เทอม 1: ${numFull(t1Total)} · เทอม 2: ${numFull(t2Total)} บ.`);
    setProjStatCard('remain', 'คงเหลือสุทธิทั้งปีการศึกษา', numFull(sum.totals.remaining), data.hasY2 ? 'บาท' : `บาท (ยังไม่มีปีงบ ${sum.fiscalY2Be})`);
    if (!sum.rows.length) {
      el.innerHTML = `<div class="no-data">ไม่พบโครงการในปีการศึกษา ${escHtml(acadBe)}</div>`;
      return;
    }
    el.innerHTML = sum.rows.map(r => {
      const pct = r.baseBudget > 0 ? Math.min((r.totalUsed / r.baseBudget) * 100, 100) : 0;
      const over = r.remaining < 0;
      const tag = r.matchStatus === 'both'
        ? '<span class="bu-doc-pill bu-doc-ok">🔗 2 ปีงบ</span>'
        : (r.matchStatus === 'term1_only' ? '<span class="bu-chip bu-chip-muted">เฉพาะเทอม 1</span>' : '<span class="bu-chip bu-chip-warn">เฉพาะเทอม 2</span>');
      return `<div class="proj-card proj-card-acad">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div class="proj-name">${escHtml(r.name)}</div>
          <div style="flex-shrink:0">${tag}</div>
        </div>
        <div class="proj-teacher">${escHtml(r.teacher || '—')}</div>
        <div class="proj-acad-meta">
          <span>งบทั้งปี ${fmt(r.baseBudget)}</span>
          <span>เทอม 1: ${fmt(r.t1Total)}</span>
          <span>เทอม 2: ${fmt(r.t2Total)}</span>
        </div>
        <div class="proj-budget-bar"><div class="proj-bar-fill ${over ? 'over' : ''}" style="width:${pct}%"></div></div>
        <div class="proj-numbers">
          <span class="proj-spent">รวมใช้ ${fmt(r.totalUsed)}</span>
          <span class="proj-remain ${over ? 'neg' : ''}">คงเหลือ ${fmt(r.remaining)}</span>
        </div>
      </div>`;
    }).join('');
  } catch (e) {
    if (reqId !== projAcadReqId || PROJ_VIEW_MODE !== 'academic') return;
    if (el) el.innerHTML = `<div class="no-data">โหลดข้อมูลปีการศึกษาไม่สำเร็จ: ${escHtml(e && e.message)}</div>`;
  }
}

function renderProjGrid(){
  syncProjViewControls();
  if (PROJ_VIEW_MODE === 'academic') {
    renderProjAcademicView();
    return;
  }
  projAcadReqId++;
  const el = document.getElementById('proj-grid');
  // Stage 13D: กรองเฉพาะโครงการที่มองเห็นได้ก่อน (canViewProject) — ทั้ง stat cards และการ์ดโครงการ
  // เพื่อไม่ให้ครูที่ไม่มี module flag เห็นยอดรวมงบประมาณทั้งโรงเรียนผ่าน stat card
  const visibleProjects = PROJECTS.filter(p => canViewProject(p.teacher_name));
  // คำนวณจาก PROC (อัปเดตใน memory เสมอ) — แยกเบิกแล้ว และรอเบิกให้ชัดเจน
  const visibleIds = new Set(visibleProjects.map(p=>p.id));
  const visibleProc = PROC.filter(i => visibleIds.has(i.project_id));
  const totalBudget = visibleProjects.reduce((s,p)=>s+Number(p.budget_amount||0),0);
  const totalSpent  = visibleProc.filter(i=>i.withdraw_status==='เบิกแล้ว').reduce((s,i)=>s+Number(i.amount||0),0);
  const totalPend   = visibleProc.filter(i=>i.withdraw_status!=='เบิกแล้ว').reduce((s,i)=>s+Number(i.amount||0),0);
  const yearTag = CYbe ? ` (ปีงบ ${CYbe})` : '';
  setProjStatCard('count', `โครงการ${yearTag}`, String(visibleProjects.length), 'โครงการ');
  setProjStatCard('budget', `งบตั้งไว้/ยกมา${yearTag}`, numFull(totalBudget), 'บาท');
  setProjStatCard('spent', `เบิกจ่ายแล้ว${yearTag}`, numFull(totalSpent), totalPend > 0 ? `บาท · รอเบิก ${numFull(totalPend)} บ.` : 'บาท');
  setProjStatCard('remain', `คงเหลือ${yearTag}`, numFull(totalBudget - totalSpent), totalPend > 0 ? `หักรอเบิกเหลือ ${numFull(totalBudget - totalSpent - totalPend)} บ.` : 'บาท');
  if(!visibleProjects.length){
    el.innerHTML = PROJECTS.length
      ? '<div class="no-data">ไม่มีโครงการที่คุณมีสิทธิ์เห็น</div>'
      : '<div class="no-data">ยังไม่มีโครงการ กด "+ เพิ่มโครงการ"</div>';
    return;
  }
  el.innerHTML = visibleProjects.map(p=>{
    const budgetMode=budgetModeEnabled();
    const mayEdit=budgetMode?p.can_edit:canEdit(p.teacher_name);
    const mayDelete=budgetMode?p.can_delete:mayEdit;
    const guardClass=budgetMode?'':' admin-only';
    // ใช้ PROC โดยตรง — อัปเดตทันทีเมื่อ toggle status
    const projItems = PROC.filter(i=>i.project_id===p.id);
    const spent  = projItems.filter(i=>i.withdraw_status==='เบิกแล้ว').reduce((a,i)=>a+Number(i.amount||0),0);
    const pend   = projItems.filter(i=>i.withdraw_status!=='เบิกแล้ว').reduce((a,i)=>a+Number(i.amount||0),0);
    const remain = Number(p.budget_amount||0)-spent;
    const pct = p.budget_amount>0?Math.min(spent/p.budget_amount*100,100):0;
    const over = remain<0;
    return `<div class="proj-card ${ACTIVE_PROJ_ID===p.id?'active-card':''}" data-project-id="${escHtml(p.id)}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div class="proj-name">${escHtml(p.name)}</div>
        <div style="display:flex;gap:4px;flex-shrink:0">
          ${mayEdit ? `<button type="button" class="act-btn${guardClass}" data-project-edit="${escHtml(p.id)}" title="แก้ไข">✏️</button>` : ''}
          ${mayDelete ? `<button type="button" class="act-btn del${guardClass}" data-project-delete="${escHtml(p.id)}" title="ลบ">🗑️</button>` : ''}
        </div>
      </div>
      <div class="proj-teacher">${escHtml(p.teacher_name||'—')}</div>
      <div class="proj-budget-bar"><div class="proj-bar-fill ${over?'over':''}" style="width:${pct}%"></div></div>
      <div class="proj-numbers">
        <span class="proj-spent">เบิกแล้ว ${fmt(spent)}${pend>0?` · รอเบิก ${fmt(pend)}`:''}</span>
        <span class="proj-remain ${over?'neg':''}">คงเหลือ ${fmt(remain)}</span>
      </div>
    </div>`;
  }).join('');
  el.querySelectorAll('.proj-card[data-project-id]').forEach(function(card){
    card.addEventListener('click', function(){
      const p = PROJECTS.find(function(item){ return String(item.id)===card.dataset.projectId; });
      if(p) openProjectDetail(p.id, p.name);
    });
  });
  el.querySelectorAll('[data-project-edit]').forEach(function(btn){
    btn.addEventListener('click', function(event){ event.stopPropagation(); editProj(btn.dataset.projectEdit); });
  });
  el.querySelectorAll('[data-project-delete]').forEach(function(btn){
    btn.addEventListener('click', function(event){
      event.stopPropagation();
      const p = PROJECTS.find(function(item){ return String(item.id)===btn.dataset.projectDelete; });
      if(p) askDel('project', p.id, p.name);
    });
  });
}

(function wireProjViewToggle(){
  const bind = () => {
    const btnF = document.getElementById('projModeFiscal');
    const btnA = document.getElementById('projModeAcademic');
    const selA = document.getElementById('projAcadYearSel');
    const backBtn = document.getElementById('projBackToFiscalBtn');
    if (btnF) btnF.addEventListener('click', () => {
      if (PROJ_VIEW_MODE === 'fiscal') return;
      PROJ_VIEW_MODE = 'fiscal';
      renderProjGrid();
    });
    if (btnA) btnA.addEventListener('click', () => {
      if (PROJ_VIEW_MODE === 'academic') return;
      PROJ_VIEW_MODE = 'academic';
      renderProjGrid();
    });
    if (selA) selA.addEventListener('change', () => {
      PROJ_ACAD_YEAR = Number(selA.value) || PROJ_ACAD_YEAR;
      if (PROJ_VIEW_MODE === 'academic') renderProjGrid();
    });
    if (backBtn) backBtn.addEventListener('click', () => {
      PROJ_VIEW_MODE = 'fiscal';
      renderProjGrid();
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();

async function openProjectDetail(projId, projName){
  ACTIVE_PROJ_ID = projId;
  renderProjGrid();
  document.getElementById('proj-grid').style.display='none';
  document.getElementById('proj-detail').style.display='block';
  document.getElementById('proj-detail-name').textContent = projName;
  const items = PROC.filter(i=>i.project_id===projId);
  renderProjDetailItems(items);
}

function closeProjectDetail(){
  ACTIVE_PROJ_ID = null;
  document.getElementById('proj-grid').style.display='grid';
  document.getElementById('proj-detail').style.display='none';
}

function renderProjDetailItems(items){
  const el = document.getElementById('proj-detail-content');
  if(!items.length){ el.innerHTML='<div class="no-data">ยังไม่มีรายการพัสดุที่เชื่อมกับโครงการนี้</div>'; return; }
  const sum = items.reduce((s,i)=>s+Number(i.amount||0),0);
  el.innerHTML=`<table>
    <thead><tr><th>ลำดับ</th><th>ประเภท</th><th>รายการ</th><th class="r">วงเงิน</th><th>สถานะ</th></tr></thead>
    <tbody>${items.map(i=>`<tr>
      <td style="font-family:var(--mono);font-size:12px">จ.${escHtml(i.seq)}</td>
      <td><span class="badge ${i.type==='จัดซื้อ'?'b-buy':'b-hire'}">${escHtml(i.type)}</span></td>
      <td class="ink">${escHtml(i.title)}</td>
      <td class="r">${fmt(i.amount)}</td>
      <td><span class="badge ${i.withdraw_status==='เบิกแล้ว'?'b-done':'b-pend'}">${i.withdraw_status==='เบิกแล้ว'?'เบิกแล้ว':'รอเบิก'}</span></td>
    </tr>`).join('')}</tbody>
    <tfoot><tr class="sum-row"><td colspan="3"><strong>รวม ${items.length} รายการ</strong></td><td class="r"><strong>${fmt(sum)}</strong></td><td></td></tr></tfoot>
  </table>`;
}

// ---------- PROJECT DETAIL: FINANCE TAB ----------
async function renderProjDetailFinance(){
  const el = document.getElementById('proj-detail-content');
  if(!ACTIVE_PROJ_ID){ el.innerHTML='<div class="no-data">ไม่พบโครงการ</div>'; return; }
  el.innerHTML='<div class="no-data">กำลังโหลด...</div>';
  try{
    const txs = await GET('finance_transactions',
      `select=*,fund_categories(name)&project_id=eq.${ACTIVE_PROJ_ID}&order=transaction_date.desc`
    ) || [];
    if(!txs.length){
      el.innerHTML='<div class="no-data">ยังไม่มีรายการการเงินที่เชื่อมกับโครงการนี้</div>';
      return;
    }
    const totalOut = txs.filter(t=>t.transaction_type==='จ่าย').reduce((s,t)=>s+Number(t.amount||0),0);
    el.innerHTML=`<table>
      <thead><tr><th>วันที่</th><th>ประเภท</th><th>หมวดเงิน</th><th>รายละเอียด</th><th>เลขที่</th><th class="r">จำนวนเงิน</th></tr></thead>
      <tbody>${txs.map(t=>{
        const typeColor=t.transaction_type==='รับ'?'var(--up)':t.transaction_type==='จ่าย'?'var(--signal)':'var(--slate)';
        const fundName=(t.fund_categories&&t.fund_categories.name)?t.fund_categories.name:'—';
        return `<tr>
          <td style="white-space:nowrap">${escHtml(fmtDate(t.transaction_date))}</td>
          <td><span style="font-size:11px;font-weight:700;color:${typeColor}">${escHtml(t.transaction_type||'—')}</span></td>
          <td class="ink">${escHtml(fundName)}</td>
          <td>${escHtml(t.description||'—')}</td>
          <td><span style="font-family:var(--mono);font-size:12px">${escHtml(t.document_no||'—')}</span></td>
          <td class="r" style="color:${typeColor}">${fmt(t.amount)}</td>
        </tr>`;
      }).join('')}</tbody>
      <tfoot><tr class="sum-row">
        <td colspan="5"><strong>รวม ${txs.length} รายการ</strong></td>
        <td class="r"><strong style="color:var(--signal)">${fmt(totalOut)}</strong></td>
      </tr></tfoot>
    </table>`;
  }catch(e){
    renderTextMessage(el, 'โหลดรายการการเงินไม่ได้: '+e.message);
  }
}

let projectFormContext;
function showProjectForm(project){
  const budgetMode=budgetModeEnabled();
  if(budgetMode && (project ? !project.can_edit : !BudgetActions.canCreateProject())) return;
  projectFormContext=budgetMode?{year:CY,project:project&&{...project}}:null;
  document.getElementById('projEditId').value=project?.id||'';
  document.getElementById('projName').value=project?.name||'';
  const teacher=document.getElementById('projTeacher');
  teacher.value=project?.teacher_name||'';
  teacher.readOnly=budgetMode;
  const ownersButton=document.getElementById('project-owners-open');
  if(ownersButton) ownersButton.hidden=!(budgetMode&&project&&BudgetActions.canManageYears());
  teacher.placeholder=budgetMode?'ใช้บัญชีโรงเรียนของผู้สร้างโครงการ':'ชื่อ-สกุล';
  document.getElementById('projBudget').value=project?.budget_amount??'';
  document.getElementById('projFormTitle').textContent=project?'แก้ไขโครงการ':'เพิ่มโครงการ';
  document.getElementById('projOverlay').classList.add('open');
}
function openProjectForm(){ showProjectForm(); }
function closeProjForm(){
  projectFormContext=null;
  document.getElementById('projOverlay').classList.remove('open');
}
function editProj(id){
  const project=PROJECTS.find(row=>row.id===id);
  if(project) showProjectForm(project);
}
async function saveProjItem(){
  if(budgetModeEnabled()){
    const context=projectFormContext;
    if(!context||context.year!==CY){ appNotify('ปีงบประมาณเปลี่ยนแล้ว กรุณาเปิดฟอร์มใหม่'); return; }
    const name=document.getElementById('projName').value.trim();
    const amount=Number(document.getElementById('projBudget').value);
    if(!name){ appNotify('กรุณาระบุชื่อโครงการ'); return; }
    if(!Number.isFinite(amount)||amount<0){ appNotify('กรุณาระบุงบประมาณที่ถูกต้อง'); return; }
    try{
      await BudgetActions.manageProject(context.project?'edit':'create',context.year,context.project,name,amount);
    }catch(e){ appNotify('บันทึกไม่ได้: '+e.message); return; }
    closeProjForm();
    try{
      await BudgetActions.loadCapabilities();
      checkAdminSession();
      await loadAll();
    }catch(e){ appNotify('บันทึกโครงการแล้ว แต่โหลดข้อมูลล่าสุดไม่ได้: '+e.message); }
    return;
  }
  if(!adminGuard()) return;
  const name=document.getElementById('projName').value.trim();
  if(!name){appNotify('กรุณาระบุชื่อโครงการ');return}
  const eid=document.getElementById('projEditId').value;
  if(eid){
    const existing = PROJECTS.find(x=>x.id===eid);
    if(existing && !canEdit(existing.teacher_name)){ appNotify('คุณไม่มีสิทธิ์แก้ไขโครงการนี้'); return; }
  }
  const teacherName = document.getElementById('projTeacher').value.trim();
  const budgetAmount = parseFloat(document.getElementById('projBudget').value)||0;
  show('loadingOverlay','flex');
  try{
    await RPC('fn_save_project', {
      p_id: eid || null, ...currentAuthParams(),
      p_year_id: CY, p_name: name, p_teacher_name: teacherName, p_budget_amount: budgetAmount
    });
    await loadAll(); closeProjForm();
  }catch(e){ hide('loadingOverlay'); appNotify('บันทึกไม่ได้: '+e.message); }
}

const projectOwnersOpen=document.getElementById('project-owners-open');
if(projectOwnersOpen?.addEventListener){
  const modal=document.getElementById('project-owners-dialog');
  const list=document.getElementById('project-owners-list');
  const form=document.getElementById('project-owners-form');
  const status=document.getElementById('project-owners-status');
  const submit=form.querySelector('button');
  let ownersContext;

  projectOwnersOpen.addEventListener('click',async()=>{
    const context=projectFormContext;
    if(!context?.project||!budgetModeEnabled()||!BudgetActions.canManageYears()) return;
    ownersContext=null;
    submit.disabled=true;
    list.replaceChildren();
    status.textContent='กำลังโหลดรายชื่อ';
    modal.showModal();
    try{
      const data=await BudgetActions.projectOwners(context.project.id);
      if(!modal.open||projectFormContext!==context) return;
      for(const entry of data.candidates){
        const label=document.createElement('label');
        const input=document.createElement('input');
        input.type='checkbox';
        input.value=entry.id;
        input.checked=entry.owner===true;
        label.append(input, ' '+entry.name);
        const line=document.createElement('div');
        line.append(label);
        list.append(line);
      }
      ownersContext={context,version:data.version};
      submit.disabled=false;
      status.textContent='';
    }catch(e){ status.textContent=e.message; }
  });

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!ownersContext||ownersContext.context!==projectFormContext) return;
    const {context,version}=ownersContext;
    const ids=Array.from(list.querySelectorAll('input:checked'),input=>input.value).sort();
    if(!ids.length){ status.textContent='กรุณาเลือกผู้รับผิดชอบอย่างน้อยหนึ่งคน'; return; }
    submit.disabled=true;
    try{
      const saved=await BudgetActions.saveProjectOwners(context.project.id,version,ids);
      if(projectFormContext===context){
        context.project.updated_at=saved.version;
        context.project.teacher_name=saved.teacher_name;
        document.getElementById('projTeacher').value=saved.teacher_name;
      }
      modal.close();
      await loadAll();
    }catch(e){ status.textContent=e.message; }
    finally{ submit.disabled=false; }
  });
}
