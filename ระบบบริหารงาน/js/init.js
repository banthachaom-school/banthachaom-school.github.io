// =====================================================================
// INIT
// =====================================================================
async function init(){
  const cfg = getConfig();
  if(!cfg){
    hide('loadingOverlay');
    if(budgetModeEnabled()){
      show('budgetLoginScreen','block');
      document.getElementById('budgetLoginStatus').textContent='ยังโหลดระบบบัญชีโรงเรียนไม่ได้ กรุณาเปิดหน้าใหม่';
    }else{
      show('setupScreen','block');
    }
    return;
  }
  try{
    if(budgetModeEnabled()) await BudgetActions.loadCapabilities();
    await loadYears();
    hide('loadingOverlay');
    show('mainApp');
    document.querySelector('.app').classList.add('show');
    checkAdminSession();
    await loadAll();
    updateStaffHeaderDisplay();
    // ตัดรหัสผ่านรวมออก (2026-07-07) — ไม่ auto-open Teacher Selector ตอนโหลดหน้าอีกต่อไป
    // จะเปิดเองเมื่อเข้าเมนูพัสดุ/การเงิน/เงินนอก (goPage() ใน js/navigation.js) หรือกด adminGuard() ที่ล้มเหลว
  }catch(e){
    hide('loadingOverlay');
    if(budgetModeEnabled()){
      show('budgetLoginScreen','block');
      document.getElementById('budgetLoginStatus').textContent=e.message;
      return;
    }
    show('setupScreen','block');
    document.getElementById('setupError').style.display='block';
    document.getElementById('setupError').textContent = 'เชื่อมต่อไม่ได้: '+e.message+' — กรุณาตรวจสอบ URL และ Key';
  }
}

async function connectSupabase(){
  const url = document.getElementById('sbUrl').value.trim();
  const key = document.getElementById('sbKey').value.trim();
  if(!url||!key){ appNotify('กรุณาใส่ URL และ Key'); return; }
  setConfig(url,key);
  show('loadingOverlay','flex');
  hide('setupScreen');
  try{
    await loadYears();
    hide('loadingOverlay');
    show('mainApp');
    document.querySelector('.app').classList.add('show');
    checkAdminSession();
    await loadAll();
    updateStaffHeaderDisplay();
    // ตัดรหัสผ่านรวมออก (2026-07-07) — ไม่ auto-open Teacher Selector ตอนโหลดหน้าอีกต่อไป
    // จะเปิดเองเมื่อเข้าเมนูพัสดุ/การเงิน/เงินนอก (goPage() ใน js/navigation.js) หรือกด adminGuard() ที่ล้มเหลว
  }catch(e){
    hide('loadingOverlay');
    show('setupScreen','block');
    document.getElementById('setupError').style.display='block';
    document.getElementById('setupError').textContent = 'เชื่อมต่อไม่ได้: '+e.message;
  }
}

async function loadYears(){
  YEARS = await GET('years','select=*&order=year_be.desc');
  if(!YEARS||!YEARS.length){
    // ตาราง years ว่างเปล่า — ไม่ auto-สร้างให้อีกต่อไป (เดิมมี bootstrap RPC ที่ไม่ต้องยืนยันตัวตน เป็นช่องโหว่)
    // ต้องให้ ADMIN login แล้วเพิ่มปีงบเองผ่านหน้าจัดการปี
    throw new Error('ยังไม่มีปีงบประมาณในระบบ กรุณาให้ผู้ดูแลระบบเข้าสู่ระบบแล้วเพิ่มปีงบก่อน');
  }
  renderYearSel();
  if(!CY){ CY=YEARS[0].id; CYbe=YEARS[0].year_be; }
}

async function loadAll(){
  show('loadingOverlay','flex');
  try{
    var [proj, proc, fund, finBal, staff, vendors] = await Promise.all([
      GET('projects',`select=*,procurement_items(id,amount,withdraw_status)&year_id=eq.${CY}&order=sort_order`),
      GET('procurement_items',`select=*,projects(name,teacher_name)&year_id=eq.${CY}&order=type,seq`),
      FUND_CATEGORIES.length ? Promise.resolve(FUND_CATEGORIES) : GET('fund_categories','select=*&order=sort_order'),
      GET('finance_fund_balances',`select=*&year_id=eq.${CY}&order=fund_name`).catch(()=>[]),
      GET('staff','select=*&order=prefix,name').catch(()=>[]),
      GET('vendors','select=*&order=name').catch(()=>[])
    ]);
    PROJECTS = proj||[]; PROC = proc||[]; FUND_CATEGORIES = fund||[]; FINANCE_BALANCES = finBal||[]; STAFF_LIST = staff||[]; VENDORS_LIST = vendors||[];
    if(typeof BudgetUpgrades!=='undefined' && typeof BudgetUpgrades.clearAcademicCache==='function') BudgetUpgrades.clearAcademicCache();
    hide('loadingOverlay');
    renderDashboard();
    renderProjGrid();
    renderProc();
    fillProjSelects();
    renderStaffTable();
    renderVendorsTable();
    // Stage 13D: STAFF_LIST เพิ่งโหลดเสร็จ — สลับหน้าพัสดุ/การเงิน/เงินนอก เต็ม/สรุป ตาม module flag ปัจจุบัน
    if(typeof applyModulePermissionUI === 'function') applyModulePermissionUI();
  }catch(e){
    hide('loadingOverlay');
    appNotify('โหลดข้อมูลไม่ได้: '+e.message);
  }
}
