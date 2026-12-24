// =====================================================================
// DELETE
// =====================================================================
function askDel(type,id,name){
  PENDING_DEL={type,id};
  if(type==='proc'&&typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
    const item=PROC.find(row=>String(row.id)===String(id)&&String(row.year_id)===String(CY));
    PENDING_DEL.procurement=item&&{...item};
  }
  if(type==='project'&&budgetModeEnabled()){
    const project=PROJECTS.find(row=>row.id===id&&String(row.year_id)===String(CY));
    if(!project?.can_delete){ PENDING_DEL=null; return; }
    PENDING_DEL.project={...project};
  }
  document.getElementById('confirmMsg').textContent=`"${name}" จะถูกลบออกจากระบบ`;
  document.getElementById('confirmOverlay').classList.add('open');
}
function closeConfirm(){ PENDING_DEL=null; document.getElementById('confirmOverlay').classList.remove('open'); }
async function confirmDel(){
  if(!PENDING_DEL)return;
  const deletion=PENDING_DEL;
  if(!(budgetModeEnabled()&&deletion.type==='project')&&!adminGuard()){ closeConfirm(); return; }
  var type=deletion.type, id=deletion.id;
  let projectDeleted=false;
  show('loadingOverlay','flex');
  try{
    if(type==='proc'){
      if(!canEditModule('procurement')){ hide('loadingOverlay'); appNotify('คุณไม่มีสิทธิ์ลบรายการพัสดุนี้'); closeConfirm(); return; }
      if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
        const item=deletion.procurement;
        if(!item) throw new Error('ไม่พบพัสดุในปีงบที่เลือก กรุณาโหลดข้อมูลใหม่');
        await BudgetActions.procurementGeneral('delete',item.year_id,{id:item.id,version:item.updated_at});
      } else {
        await RPC('fn_delete_procurement_item', { p_id: id, ...currentAuthParams() });
      }
      FINANCE_LOADED=false;
    }
    else if(type==='project'){
      if(budgetModeEnabled()){
        if(!deletion.project||String(deletion.project.year_id)!==String(CY)) throw new Error('ปีงบประมาณเปลี่ยนแล้ว กรุณาเปิดโครงการใหม่');
        await BudgetActions.manageProject('delete',deletion.project.year_id,deletion.project);
        projectDeleted=true;
        closeConfirm();
        await BudgetActions.loadCapabilities();
        checkAdminSession();
      }else{
        const proj = PROJECTS.find(function(x){ return x.id===id; });
        if(proj && !canEdit(proj.teacher_name)){ hide('loadingOverlay'); appNotify('คุณไม่มีสิทธิ์ลบโครงการนี้'); closeConfirm(); return; }
        await RPC('fn_delete_project', { p_id: id, ...currentAuthParams() });
      }
      FINANCE_LOADED=false;
    }
    else if(type==='finance_transaction'){
      if(!canEditModule('finance')){ hide('loadingOverlay'); appNotify('คุณไม่มีสิทธิ์ลบรายการการเงินนี้'); closeConfirm(); return; }
      if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
        if(!deletion.expense) throw new Error('ไม่พบรายการจากหน้าที่เปิด กรุณาโหลดข้อมูลใหม่');
        if(deletion.expense.procurement_id){
          if(!deletion.procurement) throw new Error('ไม่พบพัสดุที่ผูกไว้ กรุณาตรวจเอกสารก่อนลบ');
          await BudgetActions.write('delete',BudgetActions.references(deletion.procurement,deletion.expense));
          await loadAll();
        } else {
          await BudgetActions.financeGeneral('delete',deletion.expense.year_id,{
            id:deletion.expense.id,version:deletion.expense.updated_at
          });
        }
      } else {
        // ถ้า transaction ผูกกับ procurement_item → revert สถานะพัสดุก่อน DEL
        // (ป้องกันพัสดุแสดง "เบิกแล้ว" ทั้งที่ไม่มี finance record รองรับแล้ว)
        var linkedTx = FINANCE_TRANSACTIONS.find(function(t){ return String(t.id)===String(id); });
        if(linkedTx && linkedTx.procurement_id){
          await RPC('fn_update_procurement_withdraw', { p_id: linkedTx.procurement_id, ...currentAuthParams(), p_status:'ยังไม่เบิก', p_withdraw_no:null });
          var linkedProc = PROC.find(function(i){ return i.id===linkedTx.procurement_id; });
          if(linkedProc){ linkedProc.withdraw_status='ยังไม่เบิก'; linkedProc.withdraw_no=null; }
        }
        await RPC('fn_delete_finance_transaction', { p_id: id, ...currentAuthParams() });
      }
      FINANCE_LOADED=false;
    }
    else if(type==='external_transaction'){
      if(!canEditModule('finance')){ hide('loadingOverlay'); appNotify('คุณไม่มีสิทธิ์ลบรายการเงินนอกนี้'); closeConfirm(); return; }
      if(budgetModeEnabled()){
        const item=deletion.external;
        if(!item)throw new Error('ไม่พบรายการจากหน้าที่เปิด กรุณาโหลดล่าสุด');
        await BudgetActions.external('delete_entry',{id,version:item.version});
      }else{
        await RPC('fn_delete_external_transaction', { p_id: id, ...currentAuthParams() });
      }
      EXT_LOADED=false;
    }
    if(type==='finance_transaction'){
      await loadFinanceData();
      if(FIN_TAB==='transactions') loadTransactions();
    } else if(type==='external_transaction'){
      await loadExternalData();
    } else {
      await loadAll();
    }
    closeConfirm();
  }catch(e){ hide('loadingOverlay'); appNotify((projectDeleted?'ลบโครงการแล้ว แต่โหลดข้อมูลล่าสุดไม่ได้: ':'ลบไม่ได้: ')+e.message); }
}
