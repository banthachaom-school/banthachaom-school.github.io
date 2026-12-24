// =====================================================================
// VENDORS MANAGEMENT (ร้านค้า/ผู้รับจ้าง) — banthacha-v2 Stage 12
// CRUD สำหรับตาราง vendors — เพิ่ม/แก้ไข + search by ชื่อ/ประเภท/จังหวัด
// VENDORS_LIST โหลดครั้งเดียวตอน loadAll() (js/init.js) — หน้านี้แค่ render/แก้ไข
// switchMgmtTab() คุมการสลับ sub-tab ของหน้า "จัดการข้อมูล" (บุคลากร <-> ร้านค้า)
// =====================================================================

let vendorDirectoryRows=[];
let vendorEditVersion;
function canManageVendorForm(){
  return budgetModeEnabled()?BudgetActions.canManageVendors():isAdminIdentity();
}

function switchMgmtTab(tab){
  if(budgetModeEnabled()){
    if(tab==='staff'&&!BudgetActions.canManageStaff())return;
    if(tab==='vendors'){
      if(!BudgetActions.canManageVendors())return;
      BudgetActions.vendorDirectory().then(rows=>{
        vendorDirectoryRows=rows;
        renderVendorsTable();
      }).catch(error=>appNotify('โหลดรายชื่อผู้ค้าไม่ได้: '+error.message));
    }
  }
  document.querySelectorAll('[data-mtab]').forEach(function(btn){
    btn.classList.toggle('active', btn.dataset.mtab === tab);
  });
  var staffEl  = document.getElementById('manage-tab-staff');
  var vendorEl = document.getElementById('manage-tab-vendors');
  if(staffEl)  staffEl.style.display  = tab === 'staff'   ? 'block' : 'none';
  if(vendorEl) vendorEl.style.display = tab === 'vendors' ? 'block' : 'none';
}

function renderVendorsTable(){
  const tbody = document.getElementById('vendors-tbody');
  if(!tbody) return;
  const q = (document.getElementById('vendorSearch')?.value || '').trim().toLowerCase();
  const source=budgetModeEnabled()?vendorDirectoryRows:VENDORS_LIST;
  const list = !q ? source : source.filter(function(v){
    return (v.name||'').toLowerCase().indexOf(q) >= 0 ||
           (v.type||'').toLowerCase().indexOf(q) >= 0 ||
           (v.province||'').toLowerCase().indexOf(q) >= 0;
  });
  if(!list.length){
    tbody.innerHTML = '<tr><td colspan="4" class="no-data">'+
      (source.length ? 'ไม่พบร้านค้าที่ค้นหา' : 'ยังไม่มีข้อมูลร้านค้า กด "+ เพิ่มร้านค้า" เพื่อเริ่ม')+
      '</td></tr>';
    return;
  }
  tbody.innerHTML = list.map(function(v){
    return '<tr>'+
      '<td class="ink">'+escHtml(v.name)+'</td>'+
      '<td>'+escHtml(v.type)+'</td>'+
      '<td>'+escHtml(v.province)+'</td>'+
      '<td><button type="button" class="act-btn admin-only" data-vendor-edit="'+escHtml(v.id)+'" title="แก้ไข">✏️</button></td>'+
    '</tr>';
  }).join('');
  tbody.querySelectorAll('[data-vendor-edit]').forEach(function(btn){
    btn.addEventListener('click', function(){
      const vendor = source.find(function(v){ return String(v.id)===btn.dataset.vendorEdit; });
      if(vendor) editVendor(vendor.id);
    });
  });
}

function filterVendors(){
  renderVendorsTable();
}

function openVendorForm(){
  if(!adminGuard()) return;
  if(!canManageVendorForm()){ appNotify('ต้องใช้สิทธิ์ผู้ดูแลระบบเพื่อจัดการข้อมูลร้านค้า'); return; }
  vendorEditVersion=null;
  document.getElementById('vendorEditId').value = '';
  document.getElementById('vendorName').value = '';
  document.getElementById('vendorContact').value = '';
  document.getElementById('vendorType').value = 'บุคคลธรรมดา';
  document.getElementById('vendorTaxId').value = '';
  document.getElementById('vendorAddressNo').value = '';
  document.getElementById('vendorMoo').value = '';
  document.getElementById('vendorTambon').value = '';
  document.getElementById('vendorAmphoe').value = '';
  document.getElementById('vendorProvince').value = '';
  document.getElementById('vendorPostcode').value = '';
  document.getElementById('vendorPhone').value = '';
  document.getElementById('vendorBankAcctNo').value = '';
  document.getElementById('vendorBankAcctName').value = '';
  document.getElementById('vendorBankName').value = '';
  document.getElementById('vendorBankBranch').value = '';
  document.getElementById('vendorFormTitle').textContent = 'เพิ่มร้านค้า/ผู้รับจ้าง';
  document.getElementById('vendorOverlay').classList.add('open');
}

function closeVendorForm(){
  vendorEditVersion=null;
  document.getElementById('vendorOverlay').classList.remove('open');
}

async function editVendor(id){
  let v;
  try {
    if(budgetModeEnabled()){
      if(!canManageVendorForm())throw new Error('ต้องใช้สิทธิ์ผู้ดูแลระบบที่ยืนยันตัวตนสองขั้น');
      v=await BudgetActions.vendorPrivate(id);
      vendorEditVersion=v.version;
    }else{
      v=VENDORS_LIST.find(x=>x.id===id);
    }
  } catch(error) {
    appNotify('เปิดข้อมูลผู้ค้าไม่ได้: '+error.message);
    return;
  }
  if(!v) return;
  document.getElementById('vendorEditId').value = id;
  document.getElementById('vendorName').value = v.name || '';
  document.getElementById('vendorContact').value = v.contact_name || '';
  document.getElementById('vendorType').value = v.type || 'บุคคลธรรมดา';
  document.getElementById('vendorTaxId').value = v.tax_id || '';
  document.getElementById('vendorAddressNo').value = v.address_no || '';
  document.getElementById('vendorMoo').value = v.moo || '';
  document.getElementById('vendorTambon').value = v.tambon || '';
  document.getElementById('vendorAmphoe').value = v.amphoe || '';
  document.getElementById('vendorProvince').value = v.province || '';
  document.getElementById('vendorPostcode').value = v.postcode || '';
  document.getElementById('vendorPhone').value = v.phone || '';
  document.getElementById('vendorBankAcctNo').value = v.bank_acct_no || '';
  document.getElementById('vendorBankAcctName').value = v.bank_acct_name || '';
  document.getElementById('vendorBankName').value = v.bank_name || '';
  document.getElementById('vendorBankBranch').value = v.bank_branch || '';
  document.getElementById('vendorFormTitle').textContent = 'แก้ไขร้านค้า/ผู้รับจ้าง';
  document.getElementById('vendorOverlay').classList.add('open');
}

async function saveVendorItem(){
  if(!adminGuard()) return;
  if(!canManageVendorForm()){ appNotify('ต้องใช้สิทธิ์ผู้ดูแลระบบเพื่อจัดการข้อมูลร้านค้า'); return; }
  const name = document.getElementById('vendorName').value.trim();
  if(!name) return appNotify('กรุณาระบุชื่อร้านค้า/ผู้รับจ้าง');

  const body = {
    name,
    contact_name:   document.getElementById('vendorContact').value.trim() || null,
    type:           document.getElementById('vendorType').value,
    tax_id:         document.getElementById('vendorTaxId').value.trim() || null,
    address_no:     document.getElementById('vendorAddressNo').value.trim() || null,
    moo:            document.getElementById('vendorMoo').value.trim() || null,
    tambon:         document.getElementById('vendorTambon').value.trim() || null,
    amphoe:         document.getElementById('vendorAmphoe').value.trim() || null,
    province:       document.getElementById('vendorProvince').value.trim() || null,
    postcode:       document.getElementById('vendorPostcode').value.trim() || null,
    phone:          document.getElementById('vendorPhone').value.trim() || null,
    bank_acct_no:   document.getElementById('vendorBankAcctNo').value.trim() || null,
    bank_acct_name: document.getElementById('vendorBankAcctName').value.trim() || null,
    bank_name:      document.getElementById('vendorBankName').value.trim() || null,
    bank_branch:    document.getElementById('vendorBankBranch').value.trim() || null
  };

  const editId = document.getElementById('vendorEditId').value;
  show('loadingOverlay','flex');
  try{
    if(budgetModeEnabled()){
      if(editId&&!vendorEditVersion)throw new Error('กรุณาเปิดข้อมูลผู้ค้าจากรายการล่าสุด');
      await BudgetActions.saveVendor(editId||null,editId?vendorEditVersion:null,body);
      vendorDirectoryRows=await BudgetActions.vendorDirectory();
    }else{
      await RPC('fn_save_vendor', {
        p_id: editId || null, ...currentAuthParams(),
        p_name: body.name, p_contact_name: body.contact_name, p_type: body.type, p_tax_id: body.tax_id,
        p_address_no: body.address_no, p_moo: body.moo, p_tambon: body.tambon, p_amphoe: body.amphoe,
        p_province: body.province, p_postcode: body.postcode, p_phone: body.phone,
        p_bank_acct_no: body.bank_acct_no, p_bank_acct_name: body.bank_acct_name,
        p_bank_name: body.bank_name, p_bank_branch: body.bank_branch
      });
    }
    VENDORS_LIST = await GET('vendors','select=*&order=name') || [];
    hide('loadingOverlay');
    renderVendorsTable();
    closeVendorForm();
    showToast(editId ? 'แก้ไขข้อมูลสำเร็จ ✓' : 'เพิ่มร้านค้าสำเร็จ ✓');
  }catch(e){
    hide('loadingOverlay');
    appNotify('บันทึกไม่สำเร็จ: '+e.message);
  }
}
