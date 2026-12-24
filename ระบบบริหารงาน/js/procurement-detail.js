// =====================================================================
// PROCUREMENT DETAIL FORM (กรอกเอกสารพัสดุ) — banthacha-v2 Stage 14-16
// SECTION A: ข้อมูลหลัก auto-fill จาก procurement_item (read-only)
//            + preview เลขที่เอกสาร (create mode) หรือโหลดเลขที่ที่บันทึกแล้ว (edit mode)
// SECTION C: ตารางรายการย่อย (procurement_sub_items) — เพิ่ม/ลบ/แก้แถวได้ใน memory (CURRENT_SUB_ITEMS)
// SECTION B: ร้านค้า/ผู้รับจ้าง (dropdown จาก VENDORS_LIST)
// SECTION D: วันที่ดำเนินการ 10 รายการ
// SECTION E+F: คณะกรรมการกำหนด TOR (1-3 คน) / ตรวจรับพัสดุ (1-3 คน) — dropdown จาก STAFF_LIST
//              (ไม่บังคับครบ 3 — BLUEPRINT L561 รองรับน้อยกว่า 3 คนได้ตามระเบียบพัสดุจริง)
// SECTION G+H: วัตถุประสงค์/คุณสมบัติ TOR, แหล่งงบประมาณ, VAT, ภาษีหัก ณ ที่จ่าย, ค่าปรับ (ร้อยละต่อวัน — เพิ่ม 2026-07-08)
// ปุ่ม "บันทึก" → UPSERT procurement_details + replace procurement_sub_items ทั้งหมด
// SECTION I (พิมพ์เอกสาร PDF 16 ชุด) คือ Stage 17 ถัดไป — ยังไม่สร้างตอนนี้ตามกฎ "ห้าม build ข้าม stage"
// =====================================================================

// รายชื่อวันที่ตามลำดับ workflow จริง (BLUEPRINT §2.6 L312) ใช้ทั้งตอน populate ฟอร์มและเช็คลำดับตอน save
const PD_DATE_SEQUENCE = [
  ['pd-date-request',      'date_request',      'ขอดำเนินการ'],
  ['pd-date-approve-tor',  'date_approve_tor',  'ขออนุมัติแต่งตั้งกรรมการ TOR'],
  ['pd-date-order-tor',    'date_order_tor',    'คำสั่งแต่งตั้งกรรมการ TOR'],
  ['pd-date-agree-tor',    'date_agree_tor',    'เห็นชอบ TOR'],
  ['pd-date-request-buy',  'date_request_buy',  'ขอซื้อ/จ้าง'],
  ['pd-date-announce',     'date_announce',     'ประกาศผู้ชนะการเสนอราคา'],
  ['pd-date-order',        'date_order',        'สั่งซื้อ/จ้าง'],
  ['pd-date-due',          'date_due',          'ครบกำหนดส่งมอบ']
];
// วันที่ 2 รายการนอกลำดับหลัก (เช็คแยกกับ date_due แทน) — date_withdraw ไม่มีเงื่อนไขลำดับใน BLUEPRINT
const PD_DATE_EXTRA = [
  ['pd-date-deliver',  'date_deliver',  'ส่งมอบ/ตรวจรับจริง'],
  ['pd-date-withdraw', 'date_withdraw', 'เบิกจ่าย']
];

// bug-fixer (2026-07-07): ปุ่ม "📄 กรอกเอกสาร" ที่เปิด modal นี้ (procurement.js) มองเห็นได้ด้วยเงื่อนไข
// canEdit(เจ้าของโครงการ) || canEditModule('procurement') — คือครูที่ "แก้เฉพาะโครงการตัวเอง" (ไม่มี flag
// can_edit_procurement) ก็เปิดฟอร์มกรอกเอกสารของโครงการตัวเองได้ แต่ guard เดิมในฟังก์ชัน mutate (Stage 15)
// เช็คแค่ canEditModule('procurement') อย่างเดียว — ทำให้ครูกลุ่มนี้เปิดฟอร์มได้แต่กด "+เพิ่มรายการ"/บันทึกไม่ได้
// เพราะ guard เข้มกว่าเงื่อนไขที่ปล่อยให้เข้ามาตั้งแต่แรก ต้องใช้เงื่อนไขเดียวกันทั้งสองจุด
function canEditCurrentProcItem(){
  if(!CURRENT_PROC_ITEM) return false;
  return canEdit(CURRENT_PROC_ITEM.projects?.teacher_name) || canEditModule('procurement');
}

let detailOpenRequest;
let budgetDocumentVersion;
let CURRENT_PROC_DOC_MODE = 'full';

function setProcDocMode(mode){
  const m = mode === 'short' ? 'short' : 'full';
  CURRENT_PROC_DOC_MODE = m;
  const shortBtn = document.getElementById('pd-mode-short');
  const fullBtn  = document.getElementById('pd-mode-full');
  if(shortBtn) shortBtn.classList.toggle('active', m === 'short');
  if(fullBtn)  fullBtn.classList.toggle('active', m === 'full');
  const root = document.getElementById('procDetailOverlay');
  if(root){
    root.querySelectorAll('.pd-tor-only').forEach(function(el){
      el.classList.toggle('pd-tor-hidden', m === 'short');
    });
  }
  const hint = document.getElementById('pd-mode-hint');
  if(hint){
    hint.textContent = m === 'short'
      ? '⚡ โหมดย่อ (≤ 5,000 บ.): ซ่อนชุด TOR 5 ฉบับ (#3–#7) เหลือเฉพาะตั้งเรื่อง ร้านค้า ตรวจรับ และใบเบิก'
      : '📋 โหมดเต็ม: แสดงครบทุกขั้นตอนพร้อมชุดเอกสาร TOR (#3–#7) และเอกสารร้านค้า';
  }
  const dlAll = document.getElementById('pd-download-all-btn');
  if(dlAll){
    dlAll.textContent = m === 'short'
      ? '⬇️ ดาวน์โหลดรวมชุดย่อ (ไม่รวมชุด TOR #3–#7)'
      : '⬇️ ดาวน์โหลดรวมทั้งชุด (ครบชุด TOR + ร้านค้า + ตรวจรับ)';
  }
}

function toggleProcVatMode(){
  const vatEl = document.getElementById('pd-vat');
  const modeEl = document.getElementById('pd-vat-mode');
  if(modeEl) modeEl.disabled = !(vatEl && vatEl.checked);
  if(typeof updateSubItemsFooter === 'function') updateSubItemsFooter();
}

function autoFillProcDates(){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  if(typeof ProcurementSmart === 'undefined') return;
  const reqEl = document.getElementById('pd-date-request');
  const startIso = (reqEl && reqEl.value) || (CURRENT_PROC_ITEM && CURRENT_PROC_ITEM.report_date) || '';
  const sched = ProcurementSmart.generateProcurementDateSchedule(startIso, CURRENT_PROC_DOC_MODE);
  PD_DATE_SEQUENCE.concat(PD_DATE_EXTRA).forEach(function(row){
    const el = document.getElementById(row[0]);
    if(el && Object.prototype.hasOwnProperty.call(sched, row[1])){
      el.value = sched[row[1]] || '';
    }
  });
  const warnEl = document.getElementById('pd-date-warning');
  if(warnEl){ warnEl.style.display = 'none'; warnEl.textContent = ''; }
  showToast('📅 เติมลำดับวันที่ราชการอัตโนมัติแล้ว (ข้ามเสาร์-อาทิตย์)');
}

function autoFillOwnerCommittee(){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  const teacherName = CURRENT_PROC_ITEM?.projects?.teacher_name || '';
  const norm = function(s){ return String(s || '').replace(/\s+/g, ''); };
  const target = norm(teacherName);
  const match = target
    ? (STAFF_LIST || []).find(function(s){ return s.is_active !== false && (norm((s.prefix||'')+(s.name||'')) === target || norm(s.name) === target); })
    : null;
  if(!match){
    appNotify('ไม่พบชื่อครูเจ้าของโครงการ ('+(teacherName||'ไม่ระบุ')+') ในทะเบียนบุคลากร กรุณาเลือกจากรายการด้านล่างครับ');
    return;
  }
  const insp0 = document.getElementById('pd-insp-0');
  if(insp0) insp0.value = match.id;
  if(CURRENT_PROC_DOC_MODE === 'full'){
    const tor0 = document.getElementById('pd-tor-0');
    if(tor0) tor0.value = match.id;
  }
  const wd = document.getElementById('pd-withdrawer');
  if(wd) wd.value = match.id;
  showToast('👤 ตั้ง ' + (match.prefix || '') + match.name + ' เป็นประธานและผู้เบิกแล้ว');
}

function applyLastCommittee(){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  if(typeof ProcurementSmart === 'undefined') return;
  try{
    const raw = localStorage.getItem(ProcurementSmart.LAST_COMMITTEE_KEY);
    if(!raw){ appNotify('ยังไม่มีประวัติชุดกรรมการที่บันทึกไว้ในเครื่องนี้'); return; }
    const saved = JSON.parse(raw);
    ['pd-tor-0','pd-tor-1','pd-tor-2'].forEach(function(id, i){
      const el = document.getElementById(id);
      if(el && saved.tor && saved.tor[i]) el.value = saved.tor[i];
    });
    ['pd-insp-0','pd-insp-1','pd-insp-2'].forEach(function(id, i){
      const el = document.getElementById(id);
      if(el && saved.inspect && saved.inspect[i]) el.value = saved.inspect[i];
    });
    showToast('🕒 ดึงชุดกรรมการล่าสุดเรียบร้อย');
  }catch(e){
    appNotify('ไม่สามารถอ่านชุดกรรมการล่าสุดได้');
  }
}

function applyTorObjectivePreset(phrase){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  const el = document.getElementById('pd-tor-objective');
  if(!el || !phrase) return;
  el.value = phrase;
  el.focus();
}

async function openDetailForm(procItemId){
  const item = PROC.find(x => x.id === procItemId);
  if(!item) return;
  const request={};
  const useBudgetApi=typeof BudgetActions!=='undefined'&&BudgetActions.enabled();
  detailOpenRequest=request;
  budgetDocumentVersion=null;
  let bundle;
  CURRENT_PROC_ITEM = item;
  CURRENT_DETAIL = null;
  CURRENT_SUB_ITEMS = [];
  CURRENT_SUB_ITEMS_ORIGINAL_IDS = [];
  SUBITEMS_LOAD_ERROR = null;

  document.getElementById('pd-title').textContent   = item.title || '—';
  document.getElementById('pd-type').textContent    = item.type || '—';
  document.getElementById('pd-project').textContent = item.projects?.name || '— ไม่ระบุโครงการ —';
  document.getElementById('pd-year').textContent    = CYbe || '—';
  document.getElementById('pd-amount').textContent  = fmt(item.amount);
  document.getElementById('pd-docnumber').textContent = 'กำลังโหลด...';
  document.getElementById('pd-docnumber-tag').textContent = '';
  renderSubItemsTable(); // เคลียร์ตารางก่อนโหลดใหม่ กันข้อมูลของ item ก่อนหน้าค้าง
  populateVendorSelect(null);
  populateStaffSelects(null, null);
  populateDetailFields(null); // เคลียร์ Section D-H ก่อน กันข้อมูลของ item ก่อนหน้าค้าง (เหมือน sub-items table)
  document.getElementById('procDetailOverlay').classList.add('open');

  try{
    let rows;
    if(useBudgetApi){
      bundle=await BudgetActions.documentBundle(item);
      if(detailOpenRequest!==request) return;
      rows=bundle.detail?[bundle.detail]:[];
    } else {
      rows=await GET('procurement_details','procurement_item_id=eq.'+procItemId+'&select=*');
      if(detailOpenRequest!==request) return;
    }
    if(rows && rows.length){
      // edit mode — เคยกรอกและออกเลขที่เอกสารแล้ว ล็อคเลขเดิมไว้ ห้ามออกเลขใหม่ทับ
      CURRENT_DETAIL = rows[0];
      document.getElementById('pd-docnumber').textContent = CURRENT_DETAIL.doc_number || '—';
      document.getElementById('pd-docnumber-tag').textContent = '(บันทึกแล้ว)';
      populateDetailFields(CURRENT_DETAIL);
      populateVendorSelect(CURRENT_DETAIL.vendor_id);
      populateStaffSelects(CURRENT_DETAIL.committee_tor, CURRENT_DETAIL.committee_inspect);
    } else {
      // create mode — ยังไม่เคยกรอก แสดง preview เลขที่จะได้ ถ้ากด "บันทึก" ใน Stage 16
      // (เลขที่เอกสาร = seq ของรายการนี้ตรงๆ — ตรงกับ "ลำดับที่" ที่กรอกไว้ตอนเพิ่มรายการ, แก้ 2026-07-09)
      const next = await getNextDocNumber(item.year_id||CY, item.type, item.seq);
      if(detailOpenRequest!==request) return;
      document.getElementById('pd-docnumber').textContent = next.preview;
      document.getElementById('pd-docnumber-tag').textContent = '(preview — ยังไม่บันทึก)';
      populateVendorSelect(null);
      populateStaffSelects(null, null);
    }
  }catch(e){
    if(detailOpenRequest!==request) return;
    if(useBudgetApi) bundle=null;
    document.getElementById('pd-docnumber').textContent = '(โหลดไม่สำเร็จ: '+e.message+')';
    populateVendorSelect(null);
    populateStaffSelects(null, null);
  }

  // โหลดรายการย่อยที่เคยบันทึกไว้ (ถ้ามี) — ตาม CONSTRUCTION_PLAN Stage 15 BUILD spec
  try{
    if(useBudgetApi&&!bundle?.version) throw new Error('โหลดข้อมูลเอกสารจากบัญชีโรงเรียนไม่สำเร็จ');
    const subRows=useBudgetApi?bundle.items:
      await GET('procurement_sub_items','procurement_item_id=eq.'+procItemId+'&select=*&order=seq');
    if(detailOpenRequest!==request) return;
    CURRENT_SUB_ITEMS = (subRows||[]).map(function(r){
      return {id:r.id, seq:r.seq, description:r.description, unit:r.unit, quantity:Number(r.quantity), unit_price:Number(r.unit_price), amount:Number(r.amount)};
    });
    // snapshot id เดิมไว้ตอนโหลด — ใช้ตอน save (Stage 16) ลบชุดเดิมหลัง insert ชุดใหม่สำเร็จ (ดู saveDetailForm)
    CURRENT_SUB_ITEMS_ORIGINAL_IDS = CURRENT_SUB_ITEMS.map(function(r){ return r.id; }).filter(Boolean);
    if(useBudgetApi) budgetDocumentVersion=bundle.version;
  }catch(e){
    if(detailOpenRequest!==request) return;
    // scrutinize finding (2026-07-07, MAJOR): ห้าม swallow error เงียบๆ — ถ้า fetch ล้มเหลว (network/RLS/schema)
    // สำหรับ item ที่เคยมีรายการย่อยบันทึกไว้จริง ตารางจะโชว์ "ว่างเปล่า" เหมือนไม่เคยมีอะไร
    // ถ้ากด "บันทึก" ทับตอนนั้น จะเขียนทับข้อมูลเดิมด้วยค่าว่างแบบเงียบๆ (data loss)
    // ต้องเก็บ error ไว้เตือนเด่นชัดใน updateSubItemsFooter() + block saveDetailForm() แทน
    CURRENT_SUB_ITEMS = [];
    CURRENT_SUB_ITEMS_ORIGINAL_IDS = [];
    SUBITEMS_LOAD_ERROR = e.message || 'ไม่ทราบสาเหตุ';
  }
  renderSubItemsTable();
}

function closeDetailForm(){
  detailOpenRequest=null;
  budgetDocumentVersion=null;
  document.getElementById('procDetailOverlay').classList.remove('open');
}

// ---------- SECTION B/D-H: populate dropdown + field ตอนเปิดฟอร์ม ----------
function populateVendorSelect(selectedId){
  const sel = document.getElementById('pd-vendor');
  if(!sel) return;
  sel.replaceChildren();
  const first = document.createElement('option');
  first.value = '';
  first.textContent = '— ไม่ระบุ —';
  sel.appendChild(first);
  (VENDORS_LIST||[]).forEach(function(v){
    const option = document.createElement('option');
    option.value = v.id;
    option.textContent = v.name;
    sel.appendChild(option);
  });
  sel.value = selectedId || '';
}

// เติม dropdown กรรมการ 6 ช่อง (TOR 3 + ตรวจรับ 3) จาก STAFF_LIST (active เท่านั้น — ตาม pattern เดียวกับ
// openTeacherSelector) แล้วเลือกค่าเดิมถ้ามี (edit mode) — torArr/inspArr คือ committee_tor/committee_inspect
// jsonb array จริงจาก DB รูปแบบ [{staff_id,role}, ...] ตามลำดับ index ตรงกับตำแหน่ง fixed role ในฟอร์ม
//
// scrutinize finding (2026-07-07, MAJOR): staff.js ไม่ลบ record จริง แค่ปิดใช้งาน (is_active=false) เพื่อ
// "เก็บประวัติไว้" (staff.js header) แต่ dropdown นี้เดิมกรอง active อย่างเดียว — ถ้าคนที่เคยเป็นกรรมการถูกปิด
// ใช้งานไปแล้ว แล้วมีคนเปิดฟอร์มเก่ากลับมาแก้/บันทึกซ้ำ ช่องนั้นจะไม่มี option ให้เลือกค่าเดิม (เงียบๆ ไม่ error)
// พอกด "บันทึก" จะเขียน staff_id: null ทับ ลบชื่อกรรมการจริงออกจากประวัติถาวร ต้องเติม option ของคนที่เคย
// ถูกอ้างถึงไว้ด้วยแม้จะปิดใช้งานแล้ว เพื่อรักษาค่าเดิมไว้ได้
function populateStaffSelects(torArr, inspArr){
  const activeStaff = (STAFF_LIST||[]).filter(function(s){ return s.is_active !== false; });
  const activeIds = new Set(activeStaff.map(function(s){ return s.id; }));
  const referencedIds = [].concat(torArr||[], inspArr||[]).map(function(c){ return c.staff_id; }).filter(Boolean);
  const inactiveButReferenced = (STAFF_LIST||[]).filter(function(s){ return !activeIds.has(s.id) && referencedIds.indexOf(s.id) >= 0; });

  const staffOptions = activeStaff.map(function(s){
    return { id:s.id, label:(s.prefix||'')+(s.name||'') };
  }).concat(inactiveButReferenced.map(function(s){
    return { id:s.id, label:(s.prefix||'')+(s.name||'')+' (ปิดใช้งาน)' };
  }));
  ['pd-tor-0','pd-tor-1','pd-tor-2','pd-insp-0','pd-insp-1','pd-insp-2'].forEach(function(id){
    const sel = document.getElementById(id);
    if(!sel) return;
    sel.replaceChildren();
    const first = document.createElement('option');
    first.value = '';
    first.textContent = '— เลือก —';
    sel.appendChild(first);
    staffOptions.forEach(function(item){
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.label;
      sel.appendChild(option);
    });
  });
  const wdSel = document.getElementById('pd-withdrawer');
  if(wdSel){
    wdSel.replaceChildren();
    const firstWd = document.createElement('option');
    firstWd.value = '';
    firstWd.textContent = '— ใช้ครูเจ้าของโครงการอัตโนมัติ —';
    wdSel.appendChild(firstWd);
    staffOptions.forEach(function(item){
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.label;
      wdSel.appendChild(option);
    });
  }
  (torArr||[]).forEach(function(c, i){
    const sel = document.getElementById('pd-tor-'+i);
    if(sel) sel.value = c.staff_id || '';
  });
  (inspArr||[]).forEach(function(c, i){
    const sel = document.getElementById('pd-insp-'+i);
    if(sel) sel.value = c.staff_id || '';
  });
}

// เติม/เคลียร์ Section D (วันที่), G (TOR text), H (งบประมาณ/ภาษี) จาก procurement_details row
// (detail=null → เคลียร์ทุกช่องกลับค่าว่าง/default ใช้ตอนเปิดฟอร์ม item ใหม่กัน state ของ item ก่อนหน้าค้าง)
function populateDetailFields(detail){
  PD_DATE_SEQUENCE.concat(PD_DATE_EXTRA).forEach(function(row){
    const el = document.getElementById(row[0]);
    if(el) el.value = (detail && detail[row[1]]) ? detail[row[1]] : '';
  });
  const meta = typeof ProcurementSmart !== 'undefined'
    ? ProcurementSmart.decodeProcMeta(detail && detail.tor_qualification)
    : { docMode: null, vatMode: 'inclusive', validityDays: 1, receiptBook: '', receiptNo: '', withdrawerId: '' };

  const objEl = document.getElementById('pd-tor-objective');
  const qualEl = document.getElementById('pd-tor-qualification');
  const budgetEl = document.getElementById('pd-budget-source');
  const vatEl = document.getElementById('pd-vat');
  const vatModeEl = document.getElementById('pd-vat-mode');
  const whtEl = document.getElementById('pd-wht');
  const penaltyEl = document.getElementById('pd-penalty');
  const valDaysEl = document.getElementById('pd-validity-days');
  const rBookEl = document.getElementById('pd-receipt-book');
  const rNoEl = document.getElementById('pd-receipt-no');
  const wdEl = document.getElementById('pd-withdrawer');

  if(objEl)     objEl.value     = (detail && detail.tor_objective) || '';
  if(qualEl)    qualEl.value    = (detail && detail.tor_qualification) || '';
  if(budgetEl)  budgetEl.value  = (detail && detail.budget_source) || '';
  if(vatEl)     vatEl.checked   = !!(detail && detail.vat_applicable);
  if(vatModeEl) vatModeEl.value = meta.vatMode || 'inclusive';
  if(whtEl)     whtEl.value     = (detail && detail.withholding_tax != null) ? detail.withholding_tax : 0;
  if(penaltyEl) penaltyEl.value = (detail && detail.penalty_rate_percent != null)
    ? detail.penalty_rate_percent
    : (CURRENT_PROC_ITEM && CURRENT_PROC_ITEM.type === 'จัดจ้าง' ? 0.10 : 0.20);
  if(valDaysEl) valDaysEl.value = meta.validityDays || 1;
  if(rBookEl)   rBookEl.value   = meta.receiptBook || '';
  if(rNoEl)     rNoEl.value     = meta.receiptNo || '';
  if(wdEl)      wdEl.value      = meta.withdrawerId || '';

  const inferredMode = meta.docMode || (typeof ProcurementSmart !== 'undefined'
    ? ProcurementSmart.inferDefaultDocMode(CURRENT_PROC_ITEM && CURRENT_PROC_ITEM.amount)
    : 'full');
  setProcDocMode(inferredMode);
  toggleProcVatMode();

  const warnEl = document.getElementById('pd-date-warning');
  if(warnEl){ warnEl.style.display = 'none'; warnEl.textContent = ''; }
  const cmtWarnEl = document.getElementById('pd-committee-warning');
  if(cmtWarnEl){ cmtWarnEl.style.display = 'none'; cmtWarnEl.textContent = ''; }
}

// เช็คลำดับวันที่ตาม BLUEPRINT §2.6 (L312) — เตือนแต่ไม่บล็อกการบันทึก
function checkDateSequence(){
  const torOnlyKeys = new Set(['date_approve_tor', 'date_order_tor', 'date_agree_tor']);
  let prev = null;
  for(const [elId, key, label] of PD_DATE_SEQUENCE){
    if(CURRENT_PROC_DOC_MODE === 'short' && torOnlyKeys.has(key)) continue;
    const v = document.getElementById(elId)?.value;
    if(v){
      if(prev && prev.v > v) return '⚠️ ลำดับวันที่ไม่ถูกต้อง: "'+prev.label+'" ('+prev.v+') ควรอยู่ก่อน "'+label+'" ('+v+')';
      prev = {v, label};
    }
  }
  const due = document.getElementById('pd-date-due')?.value;
  const deliver = document.getElementById('pd-date-deliver')?.value;
  if(due && deliver && deliver > due) return '⚠️ วันที่ส่งมอบจริง ('+deliver+') อยู่หลังวันครบกำหนดส่งมอบ ('+due+')';
  return null;
}

function checkCommitteeWarning(){
  const torCount  = CURRENT_PROC_DOC_MODE === 'short' ? 0 : ['pd-tor-0','pd-tor-1','pd-tor-2'].filter(function(id){ return document.getElementById(id)?.value; }).length;
  const inspCount = ['pd-insp-0','pd-insp-1','pd-insp-2'].filter(function(id){ return document.getElementById(id)?.value; }).length;
  const msgs = [];
  if(torCount > 0 && torCount < 3)   msgs.push('คณะกรรมการ TOR มี '+torCount+' คน (ปกติ 3 คน)');
  if(inspCount > 0 && inspCount < 3) msgs.push('คณะกรรมการตรวจรับมี '+inspCount+' คน (ปกติ 3 คน)');
  if(!msgs.length) return null;
  return '⚠️ '+msgs.join(' / ')+' — ตามระเบียบพัสดุ วงเงินต่ำกรรมการน้อยกว่า 3 คนได้ กรุณาตรวจสอบว่าถูกต้องตามวงเงิน/วิธีจัดซื้อก่อนบันทึก';
}

// ---------- ปุ่ม "บันทึก" (Stage 16) ----------
// UPSERT procurement_details (PATCH ถ้ามีอยู่แล้ว / POST + ออก doc_number จริงถ้า create mode)
// แล้ว replace procurement_sub_items ทั้งหมด: insert ชุดใหม่ก่อน สำเร็จแล้วค่อยลบชุดเดิม (ตาม
// CURRENT_SUB_ITEMS_ORIGINAL_IDS) — ไม่ใช่ delete-then-insert กัน data loss ถ้า insert พังกลางทาง
async function saveDetailForm(){
  if(!CURRENT_PROC_ITEM) return;
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  // ต่อเนื่องจาก scrutinize finding MAJOR ของ Stage 15: ถ้าโหลดรายการย่อยเดิมไม่สำเร็จ ห้าม save ทับ
  // เด็ดขาด เพราะ CURRENT_SUB_ITEMS ตอนนี้อาจไม่ตรงกับของจริงใน DB (เสี่ยงเขียนทับ/ลบของจริงทิ้ง)
  if(SUBITEMS_LOAD_ERROR){
    appNotify('โหลดรายการย่อยเดิมไม่สำเร็จ ('+SUBITEMS_LOAD_ERROR+')\nกรุณาปิดฟอร์มแล้วเปิดใหม่ก่อนบันทึก มิฉะนั้นข้อมูลเดิมอาจถูกเขียนทับ');
    return;
  }

  const dateWarn = checkDateSequence();
  const warnEl = document.getElementById('pd-date-warning');
  if(dateWarn){
    if(warnEl){ warnEl.style.display=''; warnEl.textContent = dateWarn; }
    if(!confirm(dateWarn + '\n\nยืนยันบันทึกต่อหรือไม่?')) return;
  } else if(warnEl){
    warnEl.style.display = 'none'; warnEl.textContent = '';
  }

  // ตอบคำถาม Pam (2026-07-08): กรรมการ TOR/ตรวจรับ เลือก 1-3 คนได้จริงอยู่แล้ว (แต่ละช่องเป็น optional
  // แยกกัน) ตรงนี้แค่เพิ่ม warning ตาม BLUEPRINT L561 ที่วางแผนไว้แต่แรกแต่ยังไม่เคยสร้าง UI จริง
  const committeeWarn = checkCommitteeWarning();
  const cmtWarnEl = document.getElementById('pd-committee-warning');
  if(committeeWarn){
    if(cmtWarnEl){ cmtWarnEl.style.display=''; cmtWarnEl.textContent = committeeWarn; }
    if(!confirm(committeeWarn + '\n\nยืนยันบันทึกต่อหรือไม่?')) return;
  } else if(cmtWarnEl){
    cmtWarnEl.style.display = 'none'; cmtWarnEl.textContent = '';
  }

  const encodedMeta = typeof ProcurementSmart !== 'undefined'
    ? ProcurementSmart.encodeProcMeta({
        docMode: CURRENT_PROC_DOC_MODE,
        vatMode: document.getElementById('pd-vat-mode')?.value || 'inclusive',
        validityDays: document.getElementById('pd-validity-days')?.value || 1,
        receiptBook: document.getElementById('pd-receipt-book')?.value || '',
        receiptNo: document.getElementById('pd-receipt-no')?.value || '',
        withdrawerId: document.getElementById('pd-withdrawer')?.value || ''
      })
    : (document.getElementById('pd-tor-qualification')?.value.trim() || null);

  const detailBody = {
    procurement_item_id: CURRENT_PROC_ITEM.id,
    vendor_id: document.getElementById('pd-vendor').value || null,
    committee_tor: [
      {staff_id: document.getElementById('pd-tor-0').value || null, role: 'ผู้กำหนดรายละเอียดคุณลักษณะเฉพาะ'},
      {staff_id: document.getElementById('pd-tor-1').value || null, role: 'กรรมการ'},
      {staff_id: document.getElementById('pd-tor-2').value || null, role: 'กรรมการ'}
    ],
    committee_inspect: [
      {staff_id: document.getElementById('pd-insp-0').value || null, role: 'ผู้ตรวจรับพัสดุ'},
      {staff_id: document.getElementById('pd-insp-1').value || null, role: 'กรรมการ'},
      {staff_id: document.getElementById('pd-insp-2').value || null, role: 'กรรมการ'}
    ],
    tor_objective: document.getElementById('pd-tor-objective').value.trim() || null,
    tor_qualification: encodedMeta,
    budget_source: document.getElementById('pd-budget-source').value || null,
    vat_applicable: document.getElementById('pd-vat').checked,
    withholding_tax: Math.max(0, parseFloat(document.getElementById('pd-wht').value) || 0),
    penalty_rate_percent: Math.max(0, parseFloat(document.getElementById('pd-penalty').value) || 0)
  };
  PD_DATE_SEQUENCE.concat(PD_DATE_EXTRA).forEach(function(row){
    detailBody[row[1]] = document.getElementById(row[0]).value || null;
  });

  // Remember last used committee locally for 1-click reuse next time
  if(typeof ProcurementSmart !== 'undefined'){
    try{
      localStorage.setItem(ProcurementSmart.LAST_COMMITTEE_KEY, JSON.stringify({
        tor: detailBody.committee_tor.map(function(c){ return c.staff_id || ''; }),
        inspect: detailBody.committee_inspect.map(function(c){ return c.staff_id || ''; })
      }));
    }catch(e){}
  }

  if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
    if(!budgetDocumentVersion){ appNotify('กรุณาโหลดข้อมูลเอกสารล่าสุดก่อนบันทึก'); return; }
    const item=CURRENT_PROC_ITEM;
    const openRequest=detailOpenRequest;
    const {procurement_item_id,...details}=detailBody;
    const lines=CURRENT_SUB_ITEMS.map(r=>({
      description:r.description||'',unit:r.unit||'',quantity:Number(r.quantity),unit_price:Number(r.unit_price)
    }));
    show('loadingOverlay','flex');
    try {
      await BudgetActions.saveDocument(item,budgetDocumentVersion,details,lines);
      if(detailOpenRequest!==openRequest) return;
      showToast('บันทึกเอกสารพัสดุสำเร็จ');
      await openDetailForm(item.id);
    } catch(error) {
      if(detailOpenRequest===openRequest)appNotify('บันทึกไม่สำเร็จ: '+error.message);
    } finally {
      hide('loadingOverlay');
    }
    return;
  }

  show('loadingOverlay','flex');
  try{
    // RLS fix (2026-07-11): fn_save_procurement_detail เป็น upsert เดียว (เช็ค PATCH/POST เองฝั่ง server
    // จาก procurement_item_id) — ไม่ต้องแยก branch create/edit ฝั่ง client อีกต่อไป
    // doc_number ส่งไปเสมอ แต่ RPC จะใช้แค่ตอน insert (create mode) เท่านั้น ตอน update จะเมิน param นี้
    let docNumberForCreate = null;
    if(!(CURRENT_DETAIL && CURRENT_DETAIL.id)){
      const next = await getNextDocNumber(CY, CURRENT_PROC_ITEM.type, CURRENT_PROC_ITEM.seq);
      docNumberForCreate = next.preview;
    }
    const authP = currentAuthParams();
    CURRENT_DETAIL = await RPC('fn_save_procurement_detail', {
      p_procurement_item_id: CURRENT_PROC_ITEM.id, ...authP,
      p_vendor_id: detailBody.vendor_id, p_committee_tor: detailBody.committee_tor, p_committee_inspect: detailBody.committee_inspect,
      p_tor_objective: detailBody.tor_objective, p_tor_qualification: detailBody.tor_qualification,
      p_budget_source: detailBody.budget_source, p_vat_applicable: detailBody.vat_applicable,
      p_withholding_tax: detailBody.withholding_tax, p_penalty_rate_percent: detailBody.penalty_rate_percent,
      p_date_request: detailBody.date_request, p_date_approve_tor: detailBody.date_approve_tor,
      p_date_order_tor: detailBody.date_order_tor, p_date_agree_tor: detailBody.date_agree_tor,
      p_date_request_buy: detailBody.date_request_buy, p_date_announce: detailBody.date_announce,
      p_date_order: detailBody.date_order, p_date_due: detailBody.date_due,
      p_date_deliver: detailBody.date_deliver, p_date_withdraw: detailBody.date_withdraw,
      p_doc_number: docNumberForCreate
    });

    // fn_replace_procurement_sub_items ลบชุดเก่า+ใส่ชุดใหม่ในทรานแซกชันเดียวฝั่ง server (atomic จริง) —
    // ไม่มีสถานะ "บันทึกสำเร็จแต่ลบชุดเก่าไม่สำเร็จ" ให้ต้องดักแยกแบบเดิมอีกต่อไป ถ้าพังคือพังทั้งก้อน ไม่มี partial state
    const itemsPayload = CURRENT_SUB_ITEMS.map(function(r){
      return {
        description: r.description||'', unit: r.unit||'',
        quantity: Number(r.quantity)||0, unit_price: Number(r.unit_price)||0, amount: Number(r.amount)||0
      };
    });
    await RPC('fn_replace_procurement_sub_items', {
      p_procurement_item_id: CURRENT_PROC_ITEM.id, ...authP, p_items: itemsPayload
    });

    hide('loadingOverlay');
    showToast('บันทึกเอกสารพัสดุสำเร็จ ✓');
    await openDetailForm(CURRENT_PROC_ITEM.id); // reload จาก DB จริง — doc_number ล็อค, sub-items ได้ id ใหม่
  }catch(e){
    hide('loadingOverlay');
    appNotify('บันทึกไม่สำเร็จ: '+e.message);
  }
}

// ---------- SECTION C: รายการย่อย (Stage 15) ----------
// scrutinize finding (2026-07-07, NIT) + bug-fixer follow-up (Stage 16): เพิ่ม guard เป็น defense-in-depth
// ใช้ canEditCurrentProcItem() (ไม่ใช่ canEditModule() เฉยๆ) ให้ตรงกับเงื่อนไขที่ปล่อยให้เปิดฟอร์มนี้ได้
// ตั้งแต่แรก (ปุ่ม "📄" ใน procurement.js) มิฉะนั้นครูที่แก้ได้แค่โครงการตัวเองจะเปิดฟอร์มได้แต่กด
// "+เพิ่มรายการ"/บันทึกไม่ได้เลย เพราะ guard เข้มกว่าเงื่อนไขที่ยอมให้เข้ามา
function getProcurementVendors(){
  return typeof VENDORS_LIST !== 'undefined' && Array.isArray(VENDORS_LIST) ? VENDORS_LIST : [];
}

function applyScannedSubItems(cleanItems, replaceMode){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return false; }
  const baseArr = replaceMode ? [] : CURRENT_SUB_ITEMS.slice();
  (cleanItems || []).forEach(function(it){
    const qty = Number(it.quantity) || 1;
    const unitPrice = Number(it.unit_price) || 0;
    const amt = Math.round((Number(it.amount) || (qty * unitPrice)) * 100) / 100;
    baseArr.push({
      seq: baseArr.length + 1,
      description: String(it.description || '').trim(),
      unit: String(it.unit || 'ชิ้น').trim() || 'ชิ้น',
      quantity: qty,
      unit_price: unitPrice,
      amount: amt
    });
  });
  CURRENT_SUB_ITEMS = baseArr;
  renderSubItemsTable();
  return true;
}

function addSubItemRow(){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  CURRENT_SUB_ITEMS.push({seq: CURRENT_SUB_ITEMS.length+1, description:'', unit:'', quantity:1, unit_price:0, amount:0});
  renderSubItemsTable();
}

function removeSubItemRow(idx){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  CURRENT_SUB_ITEMS.splice(idx,1);
  CURRENT_SUB_ITEMS.forEach(function(r,i){ r.seq = i+1; });
  renderSubItemsTable();
}

// อัปเดตแค่ field ตัวเลข (quantity/unit_price) แล้ว recalc amount ของแถวนั้น — อัปเดตเฉพาะ cell/footer
// ไม่ rebuild ทั้งตาราง กัน input เสีย focus ระหว่างพิมพ์ (ต่างจาก description/unit ที่ผูก oninput ตรงๆ
// เพราะไม่กระทบยอดรวม ไม่ต้อง re-render อะไรเลย)
// bug-fixer (2026-07-07): ระหว่างพิมพ์ "-5" ตัว input type=number จะรายงาน value="" (ยังไม่ใช่เลขสมบูรณ์)
// ตอนพิมพ์แค่ "-" ตัวเดียว — ถ้า sync inputEl.value=0 ตอนนั้นเลย จะไปทับตัว "-" ที่เพิ่งพิมพ์ ทำให้พิมพ์
// เครื่องหมายลบไม่ได้เลย (bug ที่ Pam เจอ) แก้โดย "ไม่แตะ" input.value ระหว่างพิมพ์เด็ดขาด —
// เก็บค่าดิบ (อาจติดลบชั่วคราว) ไว้ใน state ปกติ แต่คำนวณ amount/ยอดรวมด้วย max(0,...) เสมอ กันยอดติดลบ
// ระหว่างพิมพ์ ส่วนการ clamp ค่าจริงถาวร (เขียนทับ input ที่ผู้ใช้เห็น) ทำตอน blur เท่านั้น (ดู clampSubItemField)
function updateSubItemAmount(idx, field, value){
  if(!canEditCurrentProcItem()){ appNotify('คุณไม่มีสิทธิ์แก้ไขเอกสารพัสดุนี้'); return; }
  const row = CURRENT_SUB_ITEMS[idx];
  if(!row) return;
  row[field] = parseFloat(value) || 0;
  row.amount = Math.max(0, Number(row.quantity)||0) * Math.max(0, Number(row.unit_price)||0);
  const cell = document.getElementById('pd-sub-amt-'+idx);
  if(cell) cell.textContent = fmt(row.amount);
  updateSubItemsFooter();
}

// clamp ค่าติดลบให้จริงถาวรตอนออกจากช่อง (blur) — HTML min="0" ไม่บังคับค่าจริงเพราะ input ไม่ได้อยู่ใน
// <form> ที่ submit จึงต้องบังคับเองตรงนี้ ตอน blur เท่านั้น (ไม่ใช่ทุก keystroke) เพื่อไม่รบกวนการพิมพ์
function clampSubItemField(idx, field, inputEl){
  const row = CURRENT_SUB_ITEMS[idx];
  if(!row) return;
  if(row[field] < 0){
    row[field] = 0;
    inputEl.value = 0;
    row.amount = Math.max(0, Number(row.quantity)||0) * Math.max(0, Number(row.unit_price)||0);
    const cell = document.getElementById('pd-sub-amt-'+idx);
    if(cell) cell.textContent = fmt(row.amount);
    updateSubItemsFooter();
  }
}

function renderSubItemsTable(){
  const tbody = document.getElementById('pd-subitems-tbody');
  if(!tbody) return;
  if(!CURRENT_SUB_ITEMS.length){
    tbody.innerHTML = '<tr><td colspan="6" class="no-data">ยังไม่มีรายการย่อย กด "+ เพิ่มรายการ" เพื่อเริ่ม</td></tr>';
    updateSubItemsFooter();
    return;
  }
  tbody.innerHTML = CURRENT_SUB_ITEMS.map(function(row, idx){
    return '<tr>'+
      '<td><input class="fc" style="padding:6px 8px;font-size:13px" type="text" value="'+escHtml(row.description)+'" placeholder="รายละเอียด" data-sub-text="description" data-index="'+idx+'"></td>'+
      '<td><input class="fc" style="padding:6px 8px;font-size:13px" type="text" value="'+escHtml(row.unit)+'" placeholder="หน่วย" data-sub-text="unit" data-index="'+idx+'"></td>'+
      '<td><input class="fc" style="padding:6px 8px;font-size:13px;text-align:right" type="number" step="any" min="0" value="'+escHtml(row.quantity)+'" data-sub-number="quantity" data-index="'+idx+'"></td>'+
      '<td><input class="fc" style="padding:6px 8px;font-size:13px;text-align:right" type="number" step="any" min="0" value="'+escHtml(row.unit_price)+'" data-sub-number="unit_price" data-index="'+idx+'"></td>'+
      '<td class="r" id="pd-sub-amt-'+idx+'">'+fmt(row.amount)+'</td>'+
      '<td><button type="button" class="act-btn del" data-sub-delete="'+idx+'" title="ลบ">🗑️</button></td>'+
    '</tr>';
  }).join('');
  tbody.querySelectorAll('[data-sub-text]').forEach(function(input){
    input.addEventListener('input', function(){
      const row = CURRENT_SUB_ITEMS[Number(input.dataset.index)];
      if(row) row[input.dataset.subText] = input.value;
    });
  });
  tbody.querySelectorAll('[data-sub-number]').forEach(function(input){
    input.addEventListener('input', function(){
      updateSubItemAmount(Number(input.dataset.index), input.dataset.subNumber, input.value);
    });
    input.addEventListener('blur', function(){
      clampSubItemField(Number(input.dataset.index), input.dataset.subNumber, input);
    });
  });
  tbody.querySelectorAll('[data-sub-delete]').forEach(function(btn){
    btn.addEventListener('click', function(){ removeSubItemRow(Number(btn.dataset.subDelete)); });
  });
  updateSubItemsFooter();
}

function updateSubItemsFooter(){
  const tfoot = document.getElementById('pd-subitems-tfoot');
  const sum = CURRENT_SUB_ITEMS.reduce(function(s,r){ return s+Number(r.amount||0); }, 0);
  const vatChecked = !!document.getElementById('pd-vat')?.checked;
  const vatMode = document.getElementById('pd-vat-mode')?.value || 'inclusive';
  const money = (typeof ProcurementSmart !== 'undefined')
    ? ProcurementSmart.calcProcTotals(sum, vatChecked, vatMode)
    : { baseAmount: sum, vatAmount: vatChecked ? sum * 0.07 : 0, grandTotal: vatChecked ? sum * 1.07 : sum };
  if(tfoot){
    if(!CURRENT_SUB_ITEMS.length){
      tfoot.innerHTML = '';
    } else if(vatChecked){
      tfoot.innerHTML =
        '<tr><td colspan="4" style="font-size:12.5px;color:var(--muted)">มูลค่าก่อน VAT ('+fmt(money.baseAmount)+') + VAT 7% ('+fmt(money.vatAmount)+')</td><td class="r" style="font-size:12.5px;color:var(--muted)">'+fmt(money.vatAmount)+'</td><td></td></tr>' +
        '<tr class="sum-row"><td colspan="4"><strong>รวมสุทธิ (รวม VAT)</strong></td><td class="r"><strong>'+fmt(money.grandTotal)+'</strong></td><td></td></tr>';
    } else {
      tfoot.innerHTML = '<tr class="sum-row"><td colspan="4"><strong>รวมทั้งสิ้น</strong></td><td class="r"><strong>'+fmt(sum)+'</strong></td><td></td></tr>';
    }
  }
  const warnEl = document.getElementById('pd-subitems-warning');
  if(!warnEl) return;

  if(SUBITEMS_LOAD_ERROR){
    warnEl.style.display = '';
    warnEl.style.background = '#fee2e2';
    warnEl.style.color = '#991b1b';
    warnEl.textContent = '⚠️ โหลดรายการย่อยเดิมไม่สำเร็จ ('+SUBITEMS_LOAD_ERROR+') — ห้ามกด "บันทึก" จนกว่าจะโหลดสำเร็จ มิฉะนั้นข้อมูลเดิมอาจถูกเขียนทับ';
    return;
  }
  warnEl.style.background = '#fff3cd';
  warnEl.style.color = '#856404';

  const budget = Number((CURRENT_PROC_ITEM && CURRENT_PROC_ITEM.amount) || 0);
  if(CURRENT_SUB_ITEMS.length && Math.abs(money.grandTotal - budget) > 0.01){
    warnEl.style.display = '';
    warnEl.textContent = '⚠️ ยอดสุทธิรายการย่อย ('+fmt(money.grandTotal)+') ≠ วงเงิน ('+fmt(budget)+') — กรุณาตรวจสอบ';
  } else {
    warnEl.style.display = 'none';
    warnEl.textContent = '';
  }
}
