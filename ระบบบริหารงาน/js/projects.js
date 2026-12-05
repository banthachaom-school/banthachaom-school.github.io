// =====================================================================
// PROJECTS
// =====================================================================
function renderProjGrid(){
  const el = document.getElementById('proj-grid');
  // Stage 13D: กรองเฉพาะโครงการที่มองเห็นได้ก่อน (canViewProject) — ทั้ง stat cards และการ์ดโครงการ
  // เพื่อไม่ให้ครูที่ไม่มี module flag เห็นยอดรวมงบประมาณทั้งโรงเรียนผ่าน stat card
  const visibleProjects = PROJECTS.filter(p => canViewProject(p.teacher_name));
  // คำนวณจาก PROC (อัปเดตใน memory เสมอ) — เฉพาะ เบิกแล้ว เท่านั้น
  const visibleIds = new Set(visibleProjects.map(p=>p.id));
  const visibleProc = PROC.filter(i => visibleIds.has(i.project_id));
  const totalBudget = visibleProjects.reduce((s,p)=>s+Number(p.budget_amount||0),0);
  const totalSpent  = visibleProc.filter(i=>i.withdraw_status==='เบิกแล้ว').reduce((s,i)=>s+Number(i.amount||0),0);
  document.getElementById('proj-stat-count').textContent  = visibleProjects.length;
  document.getElementById('proj-stat-budget').textContent = numFull(totalBudget);
  document.getElementById('proj-stat-spent').textContent  = numFull(totalSpent);
  document.getElementById('proj-stat-remain').textContent = numFull(totalBudget - totalSpent);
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
        <span class="proj-spent">ใช้ไป ${fmt(spent)}</span>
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
    if(!context||context.year!==CY){ alert('ปีงบประมาณเปลี่ยนแล้ว กรุณาเปิดฟอร์มใหม่'); return; }
    const name=document.getElementById('projName').value.trim();
    const amount=Number(document.getElementById('projBudget').value);
    if(!name){ alert('กรุณาระบุชื่อโครงการ'); return; }
    if(!Number.isFinite(amount)||amount<0){ alert('กรุณาระบุงบประมาณที่ถูกต้อง'); return; }
    try{
      await BudgetActions.manageProject(context.project?'edit':'create',context.year,context.project,name,amount);
    }catch(e){ alert('บันทึกไม่ได้: '+e.message); return; }
    closeProjForm();
    try{
      await BudgetActions.loadCapabilities();
      checkAdminSession();
      await loadAll();
    }catch(e){ alert('บันทึกโครงการแล้ว แต่โหลดข้อมูลล่าสุดไม่ได้: '+e.message); }
    return;
  }
  if(!adminGuard()) return;
  const name=document.getElementById('projName').value.trim();
  if(!name){alert('กรุณาระบุชื่อโครงการ');return}
  const eid=document.getElementById('projEditId').value;
  if(eid){
    const existing = PROJECTS.find(x=>x.id===eid);
    if(existing && !canEdit(existing.teacher_name)){ alert('คุณไม่มีสิทธิ์แก้ไขโครงการนี้'); return; }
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
  }catch(e){ hide('loadingOverlay'); alert('บันทึกไม่ได้: '+e.message); }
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
