// Activation belongs to the reviewed, co-located release. All requests use SchoolAuth.
const BudgetActions = (() => {
  let busy = false;
  let pending;
  let capabilities;
  const enabled = () => document.documentElement.dataset.budgetApi === 'enabled';
  const pendingFields = new Map([
    ['fields','รูปแบบข้อมูล'],['seq','ลำดับที่'],['type','ประเภทจัดซื้อ/จัดจ้าง'],
    ['title','ชื่อรายการ'],['project_id','โครงการ'],['report_date','วันที่รายงาน'],
    ['amount','วงเงิน'],['withdraw_status','สถานะการเบิก'],['withdraw_no','เลขที่ใบเบิก']
  ]);
  const messages = {
    budget_account_not_active: 'บัญชีโรงเรียนหรือเซสชันใช้งานไม่ได้ กรุณาเข้าสู่ระบบโรงเรียนใหม่',
    budget_forbidden: 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้',
    invalid_pending_batch_row: 'กรุณาตรวจลำดับที่ โครงการ วันที่รายงาน วงเงิน และสถานะการเบิก รายการรอเบิกใช้เลขที่ใบเบิกไม่ได้',
    budget_project_scope_mismatch: 'รายการพัสดุอยู่นอกขอบเขตโครงการของคำขอ',
    procurement_payment_state_changed: 'ข้อมูลการเบิกเปลี่ยนแล้ว กรุณาโหลดรายการล่าสุด',
    target_procurement_payment_state_changed: 'พัสดุที่จะผูกเปลี่ยนแล้ว กรุณาเลือกจากรายการล่าสุด',
    linked_payment_requires_review: 'ข้อมูลพัสดุและรายจ่ายต้องตรวจจากเอกสารก่อนแก้',
    payment_project_must_match_procurement: 'โครงการของรายจ่ายกับพัสดุต้องตรงกัน',
    payment_must_match_procurement_amount: 'ยอดรายจ่ายต้องตรงกับยอดพัสดุ',
    finance_requires_linked_command: 'รายการนี้ผูกกับพัสดุแล้ว กรุณาโหลดรายการล่าสุด',
    external_category_changed: 'หมวดเงินนอกเปลี่ยนแล้ว กรุณาโหลดล่าสุด',
    external_funds_row_changed: 'รายการเงินนอกเปลี่ยนแล้ว กรุณาเปิดจากข้อมูลล่าสุด',
    budget_vendor_changed: 'ข้อมูลผู้ค้าเปลี่ยนแล้ว กรุณาเปิดจากรายการล่าสุด',
    mfa_required: 'กรุณายืนยันตัวตนสองขั้นก่อนบันทึก',
    budget_year_changed: 'ปีงบประมาณเปลี่ยนแล้ว กรุณาเปิดจากข้อมูลล่าสุด',
    budget_year_in_use: 'ลบไม่ได้ เพราะปีนี้มีข้อมูลโครงการ พัสดุ หรือการเงินอยู่',
    budget_last_year: 'ต้องมีปีงบประมาณอย่างน้อยหนึ่งปี',
    budget_project_changed: 'ข้อมูลโครงการเปลี่ยนแล้ว กรุณาเปิดจากรายการล่าสุด',
    budget_project_in_use: 'ลบไม่ได้ เพราะมีรายการพัสดุหรือการเงินที่เชื่อมกับโครงการนี้',
    budget_staff_changed: 'ข้อมูลบุคลากรเปลี่ยนแล้ว กรุณาเปิดจากรายชื่อล่าสุด',
    procurement_document_changed: 'ข้อมูลเอกสารเปลี่ยนแล้ว กรุณาเปิดฟอร์มใหม่ก่อนบันทึก',
    payment_fund_unavailable: 'หมวดเงินนี้ใช้งานไม่ได้ กรุณาเลือกหมวดเงินที่เปิดใช้งาน',
    payment_date_outside_budget_year: 'วันที่จ่ายอยู่นอกปีงบประมาณของรายการ',
    invalid_payment_fields: 'ข้อมูลการเบิกจ่ายไม่ครบถ้วน กรุณาตรวจวันที่ หมวดเงิน ที่เก็บเงิน จำนวนเงิน (ทศนิยมไม่เกิน 2 ตำแหน่ง) และเลขเอกสาร/เลขใบเบิก',
    budget_client_refresh_required: 'กรุณาโหลดหน้ารุ่นใหม่ก่อนบันทึก'
  };
  function requireSameProject() {
    if (!enabled() || !window.SchoolAuth || getConfig()?.url !== SchoolAuth.projectUrl) {
      throw new Error('ระบบบันทึกยังไม่ได้เชื่อมกับฐานบัญชีโรงเรียนของหน้านี้');
    }
  }
  async function request(name, args, action) {
    requireSameProject();
    const key = JSON.stringify([name, action, args]);
    if (busy) throw new Error('กำลังบันทึก กรุณารอสักครู่');
    if (pending && pending.key !== key) {
      throw new Error('ยังตรวจผลคำขอก่อนไม่ได้ กรุณากดบันทึกซ้ำด้วยข้อมูลเดิม หรือโหลดรายการเพื่อตรวจผลก่อนเริ่มใหม่');
    }
    if (!pending) {
      const body = { ...args, p_request_id: crypto.randomUUID() };
      if (action) {
        body.p_data = { ...args.p_data };
        if (['record', 'withdraw', 'create_paid'].includes(action)) body.p_data.finance_id = crypto.randomUUID();
        if (action === 'create_paid') body.p_data.procurement_id = crypto.randomUUID();
      }
      pending = { key, body };
    }
    busy = true;
    try {
      const result = await SchoolAuth.callRpc(name, pending.body, 'api');
      pending = null;
      return result;
    } catch (error) {
      if (error.httpStatus >= 400 && error.httpStatus < 500) pending = null;
      if (error.code === 'AUTH_REQUIRED') throw error;
      if (pending) throw new Error('ยังตรวจผลการบันทึกไม่ได้ กดซ้ำด้วยข้อมูลเดิมเพื่อตรวจคำขอเดิม');
      const detail = error.message==='invalid_pending_batch_row' &&
        /^(\d+):([a-z_]+)$/.exec(error.serverDetails ?? '');
      if(detail && pendingFields.has(detail[2])){
        const invalidRow=new Error('กรุณาตรวจช่อง '+pendingFields.get(detail[2]));
        invalidRow.row=Number(detail[1]);
        throw invalidRow;
      }
      throw new Error(messages[error.message] || error.message);
    } finally {
      busy = false;
    }
  }

  function write(action, data) {
    return request('gw_budget_write', { p_action: action, p_data: data }, action);
  }
  function importPending(year, rows) {
    return request('gw_budget_import_pending', { p_year_id: year, p_rows: rows });
  }
  function financeGeneral(action, year, data) {
    return request('gw_budget_finance_general', {p_action:action,p_year_id:year,p_data:data});
  }
  function procurementGeneral(action, year, data) {
    return request('gw_budget_procurement_general', {p_action:action,p_year_id:year,p_data:data});
  }
  function external(action,data) {
    return request('gw_budget_external',{p_action:action,p_data:data});
  }
  function saveDocument(item, bundleVersion, details, items) {
    return request('gw_budget_save_document',{
      p_year_id:item.year_id,p_item_id:item.id,p_item_version:item.updated_at,p_bundle_version:bundleVersion,
      p_detail:details,p_items:items
    });
  }
  function saveVendor(id,version,vendor) {
    return request('gw_budget_save_vendor',{p_vendor_id:id,p_version:version,p_vendor:vendor});
  }
  function manageYear(action, year, id = null) {
    return request('gw_budget_manage_year',{p_action:action,p_year_be:year,p_year_id:id});
  }
  function manageProject(action, year, project, name = null, amount = null) {
    return request('gw_budget_manage_project',{
      p_action:action,p_year_id:year,p_project_id:project?.id??null,p_version:project?.updated_at??null,
      p_name:name,p_amount:amount
    });
  }
  function projectOwners(projectId) {
    requireSameProject();
    return SchoolAuth.callRpc('gw_budget_project_owners',{p_project_id:projectId},'api');
  }
  function saveProjectOwners(projectId, version, owners) {
    return request('gw_budget_project_owners',{p_project_id:projectId,p_version:version,p_owners:owners});
  }
  function manageStaff(action, staff, details = null, active = null) {
    return request('gw_budget_manage_staff',{
      p_action:action,p_staff_id:staff?.id??null,p_version:staff?.version??null,p_details:details,p_active:active
    });
  }
  function paymentFields(form) {
    return {
      date: form.transaction_date, amount: form.amount, fund_id: form.fund_category_id,
      holding: form.holding_type, document: form.document_no, description: form.description, remark: form.remark
    };
  }
  function references(item, expense) {
    return {
      year_id: item.year_id, procurement_id: item.id, procurement_version: item.updated_at,
      ...(expense && { finance_id: expense.id, finance_version: expense.updated_at })
    };
  }
  async function read(resource, parameters = {}) {
    requireSameProject();
    const args={p_resource:resource,...parameters};
    return SchoolAuth.callRpc('gw_budget_read',args,'api');
  }
  async function loadCapabilities() {
    capabilities=null;
    capabilities=await read('capabilities');
    return capabilities;
  }
  function canWrite(module) {
    if(module==='finance')return capabilities?.finance_write===true;
    if(module==='procurement')return capabilities?.school_procurement_write===true||
      (capabilities?.writable_projects?.length??0)>0;
    return false;
  }
  const canReadFinance=()=>capabilities?.finance_read===true;
  const canManageVendors=()=>capabilities?.vendor_write===true;
  const needsAdminMfa=()=>capabilities?.admin_mfa_pending===true;
  const canManageYears=()=>capabilities?.year_write===true;
  const canManageStaff=()=>capabilities?.staff_write===true;
  const canCreateProject=()=>capabilities?.project_create===true;
  async function readTable(table, query = '') {
    const supported=['years','projects','procurement_items','fund_categories','finance_fund_balances','finance_transactions',
      'staff','vendors','external_categories','external_transactions'];
    if(!supported.includes(table)) throw new Error('เมนูนี้ยังไม่ได้เชื่อมกับระบบบัญชีโรงเรียน');
    const filters=new URLSearchParams(query);
    for(const name of filters.keys()){
      if(!['select','order','year_id','id','project_id','transaction_type'].includes(name)){
        throw new Error('ตัวกรองนี้ยังใช้กับหน้ารุ่นใหม่ไม่ได้');
      }
    }
    const eq=name=>{
      const value=filters.get(name);
      if(value===null)return undefined;
      if(!value.startsWith('eq.'))throw new Error('ตัวกรองนี้ยังใช้กับหน้ารุ่นใหม่ไม่ได้');
      return value.slice(3);
    };
    return read(table,{
      p_year_id:table==='years'?eq('id'):eq('year_id')??CY,
      p_item_id:table==='procurement_items'?eq('id'):undefined,
      p_project_id:table==='projects'?eq('id')??eq('project_id'):eq('project_id'),
      p_type:eq('transaction_type')
    });
  }
  function documentBundle(item) {
    return read('procurement_bundle',{p_year_id:item.year_id,p_item_id:item.id});
  }
  const vendorDirectory=()=>read('vendor_directory');
  async function vendorPrivate(id) {
    try {
      return await read('vendor_private',{p_item_id:id});
    } catch(error) {
      if(error.message==='budget_forbidden') throw new Error('ชุดเอกสารนี้ต้องใช้ข้อมูลผู้ค้า ให้ฝ่ายพัสดุหรือการเงินดาวน์โหลด');
      throw error;
    }
  }
  async function expenseFor(item) {
    const rows=await read('linked_expense',{p_year_id:item.year_id,p_item_id:item.id});
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error(messages.linked_payment_requires_review);
    return rows[0];
  }

  return Object.freeze({ enabled, write, importPending, financeGeneral, procurementGeneral, external, paymentFields, references,
    loadCapabilities, canWrite, canReadFinance, canManageVendors, readTable, documentBundle, saveDocument,
    vendorPrivate, vendorDirectory, saveVendor, expenseFor, canManageYears, manageYear, canCreateProject, manageProject,
    canManageStaff, manageStaff, needsAdminMfa, projectOwners, saveProjectOwners });
})();
