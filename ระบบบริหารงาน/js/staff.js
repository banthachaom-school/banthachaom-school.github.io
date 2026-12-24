// =====================================================================
// STAFF MANAGEMENT (บุคลากร) — banthacha-v2 Stage 11
// CRUD สำหรับตาราง staff — เพิ่ม/แก้ไข/ปิด-เปิดใช้งาน (ไม่ลบจริง เก็บประวัติไว้)
// STAFF_LIST โหลดครั้งเดียวตอน loadAll() (js/init.js) — หน้านี้แค่ render/แก้ไข
// =====================================================================

function renderStaffTable(){
  const tbody = document.getElementById('staff-tbody');
  if(!tbody) return;
  if(!STAFF_LIST.length){
    tbody.innerHTML = '<tr><td colspan="5" class="no-data">ยังไม่มีข้อมูลบุคลากร กด "+ เพิ่มบุคลากร" เพื่อเริ่ม</td></tr>';
    return;
  }
  tbody.innerHTML = STAFF_LIST.map(function(s){
    const active = s.is_active !== false; // default true ถ้าไม่มีค่า
    return '<tr>'+
      '<td>'+escHtml(s.prefix)+'</td>'+
      '<td class="ink">'+escHtml(s.name)+'</td>'+
      '<td>'+escHtml(s.position)+'</td>'+
      '<td><button type="button" class="st-btn '+(active?'st-done':'st-pend')+' admin-only" data-staff-action="toggle" data-id="'+escHtml(s.id)+'">'+
        '<span class="st-dot '+(active?'sd-done':'sd-pend')+'"></span>'+(active?'✓ ใช้งาน':'ปิดใช้งาน')+
      '</button></td>'+
      '<td><button type="button" class="act-btn admin-only" data-staff-action="edit" data-id="'+escHtml(s.id)+'" title="แก้ไข">✏️</button></td>'+
    '</tr>';
  }).join('');
  tbody.querySelectorAll('[data-staff-action]').forEach(function(btn){
    btn.addEventListener('click', function(){
      const staff = STAFF_LIST.find(function(s){ return String(s.id)===btn.dataset.id; });
      if(!staff) return;
      if(btn.dataset.staffAction==='toggle') toggleStaffActive(staff.id, staff.is_active !== false);
      if(btn.dataset.staffAction==='edit') editStaff(staff.id);
    });
  });
}

let staffEditSnapshot;
function canManageStaffForm(){
  if(budgetModeEnabled()) return BudgetActions.canManageStaff();
  if(!adminGuard()) return false;
  if(isAdminIdentity()) return true;
  appNotify('เฉพาะผู้ดูแลระบบเท่านั้นที่จัดการข้อมูลบุคลากรได้');
  return false;
}
function showStaffFormPermissions(){
  document.getElementById('staffLegacyPermissions').style.display=budgetModeEnabled()?'none':'';
}
function openStaffForm(){
  if(!canManageStaffForm()) return;
  staffEditSnapshot=null;
  showStaffFormPermissions();
  document.getElementById('staffEditId').value = '';
  document.getElementById('staffPrefix').value = 'นาย';
  document.getElementById('staffName').value = '';
  document.getElementById('staffPosition').value = '';
  document.getElementById('staffCanProc').checked = false;
  document.getElementById('staffCanFin').checked = false;
  document.getElementById('staffFormTitle').textContent = 'เพิ่มบุคลากร';
  document.getElementById('staffOverlay').classList.add('open');
}

function closeStaffForm(){
  staffEditSnapshot=null;
  document.getElementById('staffOverlay').classList.remove('open');
}

function editStaff(id){
  if(budgetModeEnabled()&&!canManageStaffForm()) return;
  const s = STAFF_LIST.find(x => x.id === id);
  if(!s) return;
  staffEditSnapshot={id:s.id,version:s.version};
  showStaffFormPermissions();
  document.getElementById('staffEditId').value = id;
  document.getElementById('staffPrefix').value = s.prefix || 'นาย';
  document.getElementById('staffName').value = s.name || '';
  document.getElementById('staffPosition').value = s.position || '';
  document.getElementById('staffCanProc').checked = !!s.can_edit_procurement;
  document.getElementById('staffCanFin').checked = !!s.can_edit_finance;
  document.getElementById('staffFormTitle').textContent = 'แก้ไขบุคลากร';
  document.getElementById('staffOverlay').classList.add('open');
}

async function saveStaffItem(){
  if(!canManageStaffForm()) return;
  const prefix   = document.getElementById('staffPrefix').value;
  const name     = document.getElementById('staffName').value.trim();
  const position = document.getElementById('staffPosition').value.trim();
  if(!name)     return appNotify('กรุณาระบุชื่อ-สกุล');
  if(!position) return appNotify('กรุณาระบุตำแหน่ง');
  const canProc = document.getElementById('staffCanProc').checked;
  const canFin  = document.getElementById('staffCanFin').checked;

  const editId = document.getElementById('staffEditId').value;
  const budgetMode=budgetModeEnabled();
  let saved=false;

  show('loadingOverlay','flex');
  try{
    if(budgetMode){
      if(editId&&(!staffEditSnapshot?.version||staffEditSnapshot.id!==editId)) throw new Error('กรุณาเปิดฟอร์มจากรายชื่อล่าสุด');
      await BudgetActions.manageStaff(editId?'edit':'add',staffEditSnapshot,{prefix,name,position});
      saved=true;
      closeStaffForm();
    }else{
      await RPC('fn_save_staff', {
        p_id: editId || null, ...currentAuthParams(),
        p_prefix: prefix, p_name: name, p_position: position,
        p_can_edit_procurement: canProc, p_can_edit_finance: canFin
      });
    }
    STAFF_LIST = await GET('staff','select=*&order=prefix,name') || [];
    hide('loadingOverlay');
    renderStaffTable();
    closeStaffForm();
    // Stage 13D: ถ้าแก้ไข flag ของคนที่กำลังล็อกอินอยู่ตอนนี้เอง ต้อง refresh สรุป/เต็มทันที
    if(!budgetMode){
      if(typeof applyModulePermissionUI === 'function') applyModulePermissionUI();
      if(typeof renderProjGrid === 'function') renderProjGrid();
    }
    showToast(editId ? 'แก้ไขข้อมูลสำเร็จ ✓' : 'เพิ่มบุคลากรสำเร็จ ✓');
  }catch(e){
    hide('loadingOverlay');
    appNotify((saved?'บันทึกแล้ว แต่โหลดรายชื่อไม่ได้: ':'บันทึกไม่สำเร็จ: ')+e.message);
  }
}

// เปิด/ปิดใช้งาน — ไม่ลบแถวจริง (deactivate เท่านั้น ตามสเปก CONSTRUCTION_PLAN Stage 11)
async function toggleStaffActive(id, currentlyActive){
  if(!canManageStaffForm()) return;
  show('loadingOverlay','flex');
  try{
    if(budgetModeEnabled()){
      const staff=STAFF_LIST.find(row=>row.id===id);
      if(!staff?.version) throw new Error('กรุณาโหลดรายชื่อบุคลากรล่าสุด');
      await BudgetActions.manageStaff('set_active',staff,null,!currentlyActive);
    }else{
      await RPC('fn_toggle_staff_active', { p_id: id, ...currentAuthParams(), p_is_active: !currentlyActive });
    }
    STAFF_LIST = await GET('staff','select=*&order=prefix,name') || [];
    hide('loadingOverlay');
    renderStaffTable();
    showToast(currentlyActive ? 'ปิดใช้งานแล้ว' : 'เปิดใช้งานแล้ว');
  }catch(e){
    hide('loadingOverlay');
    appNotify('เปลี่ยนสถานะไม่สำเร็จ: '+e.message);
  }
}
