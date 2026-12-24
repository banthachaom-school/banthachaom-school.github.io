// =====================================================================
// FINANCE
// =====================================================================

// ---------- LOAD ----------
async function loadFinanceData(){
  show('loadingOverlay','flex');
  const err = document.getElementById('financeError');
  if(err){ err.style.display='none'; err.textContent=''; }
  try{
    FUND_CATEGORIES  = await GET('fund_categories','select=*&order=sort_order') || [];
    FINANCE_BALANCES = await GET('finance_fund_balances',`select=*&year_id=eq.${CY}&order=fund_name`) || [];
    FINANCE_LOADED   = true;
    hide('loadingOverlay');
    renderFinance();
  }catch(e){
    hide('loadingOverlay');
    FINANCE_LOADED = false;
    renderFinanceEmpty();
    if(err){
      err.style.display='block';
      err.textContent = 'ยังโหลดข้อมูลงานการเงินไม่ได้: '+e.message+' — ให้รัน supabase/schema.sql, seed.sql และ policies.sql ก่อน';
    }
  }
}

async function loadTransactions(){
  const tbody = document.getElementById('fin-tx-tbody');
  const info  = document.getElementById('fin-tx-info');
  if(!tbody) return;
  tbody.innerHTML = '<tr><td colspan="8" class="loading-tr">กำลังโหลด...</td></tr>';
  try{
    const typeFilter = document.getElementById('fin-tx-ftype')?.value || '';
    let q = `select=*,fund_categories(name),projects(name)&year_id=eq.${CY}&order=transaction_date.desc`;
    if(typeFilter) q += '&transaction_type=eq.'+encodeURIComponent(typeFilter);
    FINANCE_TRANSACTIONS = await GET('finance_transactions', q) || [];
    renderTransactions();
  }catch(e){
    renderTableMessage(tbody, 8, 'โหลดรายการไม่ได้: '+e.message);
  }
}

// ---------- RENDER BALANCE ----------
function renderFinance(){
  const totalIn  = FINANCE_BALANCES.reduce((s,i)=>s+Number(i.total_in ||0),0);
  const totalOut = FINANCE_BALANCES.reduce((s,i)=>s+Number(i.total_out||0),0);
  const balance  = FINANCE_BALANCES.reduce((s,i)=>s+Number(i.balance  ||0),0);
  document.getElementById('fin-in').textContent      = numFull(totalIn);
  document.getElementById('fin-out').textContent     = numFull(totalOut);
  document.getElementById('fin-balance').textContent = numFull(balance);
  document.getElementById('fin-funds').textContent   = FUND_CATEGORIES.length;
  document.getElementById('fin-info').textContent    = 'แสดง '+FINANCE_BALANCES.length+' หมวด/ที่เก็บเงิน ปีงบประมาณ '+(CYbe||'—');

  const tbody = document.getElementById('fin-balance-tbody');
  const tfoot = document.getElementById('fin-balance-tfoot');
  if(!FINANCE_BALANCES.length){
    tbody.innerHTML = '<tr><td colspan="5" class="no-data">ยังไม่มีรายการรับ-จ่ายในปีงบประมาณนี้</td></tr>';
    tfoot.innerHTML = '';
    return;
  }
  tbody.innerHTML = FINANCE_BALANCES.map(function(i){
    return '<tr><td class="ink">'+
      escHtml(i.fund_name||'ไม่ระบุหมวด')+'</td><td>'+escHtml(i.holding_type||'—')+'</td>'+
      '<td class="r">'+fmt(i.total_in)+'</td>'+
      '<td class="r">'+fmt(i.total_out)+'</td>'+
      '<td class="r" style="color:'+(Number(i.balance||0)<0?'var(--signal)':'var(--up)')+'">'+fmt(i.balance)+'</td></tr>';
  }).join('');
  tfoot.innerHTML = '<tr class="sum-row"><td colspan="2"><strong>รวม</strong></td>'+
    '<td class="r"><strong>'+fmt(totalIn)+'</strong></td>'+
    '<td class="r"><strong>'+fmt(totalOut)+'</strong></td>'+
    '<td class="r"><strong>'+fmt(balance)+'</strong></td></tr>';
}

function renderFinanceEmpty(){
  ['fin-in','fin-out','fin-balance','fin-funds'].forEach(function(id){
    var el = document.getElementById(id); if(el) el.textContent='—';
  });
  var info = document.getElementById('fin-info');
  if(info) info.textContent = 'ยังไม่ได้เชื่อมข้อมูลงานการเงิน';
  var tbody = document.getElementById('fin-balance-tbody');
  if(tbody) tbody.innerHTML = '<tr><td colspan="5" class="no-data">รอติดตั้งตารางการเงินใน Supabase</td></tr>';
  var tfoot = document.getElementById('fin-balance-tfoot');
  if(tfoot) tfoot.innerHTML = '';
}

// ---------- RENDER TRANSACTIONS ----------
function renderTransactions(){
  var tbody = document.getElementById('fin-tx-tbody');
  var tfoot = document.getElementById('fin-tx-tfoot');
  var info  = document.getElementById('fin-tx-info');
  var list  = FINANCE_TRANSACTIONS;

  if(info) info.textContent = 'แสดง '+list.length+' รายการ ปีงบประมาณ '+(CYbe||'—');

  if(!list.length){
    tbody.innerHTML = '<tr><td colspan="8" class="no-data">ยังไม่มีรายการรับ-จ่าย กด "+ เพิ่มรายการ" เพื่อเริ่มบันทึก</td></tr>';
    tfoot.innerHTML = '';
    return;
  }

  var totalIn  = 0;
  var totalOut = 0;
  list.forEach(function(i){
    if(i.transaction_type==='จ่าย') totalOut += Number(i.amount||0);
    else totalIn += Number(i.amount||0);
  });

  tbody.innerHTML = list.map(function(i){
    var typeColor = i.transaction_type==='รับ'?'var(--up)':i.transaction_type==='จ่าย'?'var(--signal)':'var(--slate)';
    var fundName  = (i.fund_categories && i.fund_categories.name) ? i.fund_categories.name : '—';
    var projName  = (i.projects && i.projects.name) ? i.projects.name : '';
    var descCell  = escHtml(i.description||'—')+(projName?'<br><span style="font-size:11px;color:var(--slate)">'+escHtml(projName)+'</span>':'');
    return '<tr>'+
      '<td style="white-space:nowrap">'+escHtml(fmtDate(i.transaction_date))+'</td>'+
      '<td><span style="font-size:11px;font-weight:700;color:'+typeColor+'">'+
        escHtml(i.transaction_type||'—')+'</span></td>'+
      '<td class="ink">'+escHtml(fundName)+'</td>'+
      '<td>'+descCell+'</td>'+
      '<td><span style="font-family:var(--mono);font-size:12px">'+escHtml(i.document_no||'—')+'</span></td>'+
      '<td>'+escHtml(i.holding_type||'—')+'</td>'+
      '<td class="r" style="color:'+typeColor+'">'+fmt(i.amount)+'</td>'+
      '<td><div class="act-group">'+
        '<button type="button" class="act-btn admin-only" data-fin-action="edit" data-id="'+escHtml(i.id)+'" title="แก้ไข">✏️</button>'+
        '<button type="button" class="act-btn del admin-only" data-fin-action="delete" data-id="'+escHtml(i.id)+'" title="ลบ">🗑️</button>'+
      '</div></td></tr>';
  }).join('');
  tbody.querySelectorAll('[data-fin-action]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if(btn.dataset.finAction==='edit') openFinanceForm(btn.dataset.id);
      if(btn.dataset.finAction==='delete') deleteFinanceTransaction(btn.dataset.id);
    });
  });

  tfoot.innerHTML = '<tr class="sum-row">'+
    '<td colspan="6"><strong>รวม</strong></td>'+
    '<td class="r"><strong style="color:var(--up)">'+fmt(totalIn)+
    '</strong> / <strong style="color:var(--signal)">'+fmt(totalOut)+'</strong></td>'+
    '<td></td></tr>';
}

function filterTransactions(){
  loadTransactions();
}

// ---------- FINANCE TABS ----------
function switchFinTab(tab){
  FIN_TAB = tab;
  document.querySelectorAll('[data-ftab]').forEach(function(btn){
    btn.classList.toggle('active', btn.dataset.ftab===tab);
  });
  var balEl   = document.getElementById('fin-tab-balance');
  var dailyEl = document.getElementById('fin-tab-daily');
  var txEl    = document.getElementById('fin-tab-transactions');
  if(balEl)   balEl.style.display   = tab==='balance'       ? 'block' : 'none';
  if(dailyEl) dailyEl.style.display = tab==='daily'         ? 'block' : 'none';
  if(txEl)    txEl.style.display    = tab==='transactions'  ? 'block' : 'none';
  if(tab==='transactions') loadTransactions();
  if(tab==='daily') renderDailyReport();
}

// ---------- DAILY REPORT (PIVOT) ----------
function renderDailyReport(){
  var tbody = document.getElementById('fin-daily-tbody');
  var tfoot = document.getElementById('fin-daily-tfoot');
  var info  = document.getElementById('fin-daily-info');
  if(!tbody) return;

  var COLS = ['เงินสด','เงินฝากธนาคาร','เงินฝากส่วนราชการผู้เบิก'];

  if(!FINANCE_BALANCES.length){
    tbody.innerHTML = '<tr><td colspan="5" class="no-data">ยังไม่มีข้อมูลการเงิน</td></tr>';
    tfoot.innerHTML = '';
    if(info) info.textContent = '—';
    return;
  }

  // pivot: { fund_name → { holding_type → balance } }
  var pivot = {};
  var fundOrder = []; // เก็บลำดับหมวดตามที่โหลดมา
  FINANCE_BALANCES.forEach(function(row){
    var fname = row.fund_name || 'ไม่ระบุหมวด';
    if(!pivot[fname]){ pivot[fname]={}; fundOrder.push(fname); }
    pivot[fname][row.holding_type] = Number(row.balance||0);
  });
  // กรองซ้ำ (กรณี fund ปรากฏหลาย holding_type)
  var funds = fundOrder.filter(function(v,i){ return fundOrder.indexOf(v)===i; });

  // รวมยอดรวมแต่ละ column
  var colTotal = {เงินสด:0, เงินฝากธนาคาร:0, เงินฝากส่วนราชการผู้เบิก:0};

  tbody.innerHTML = funds.map(function(fname){
    var row = pivot[fname];
    var rowTotal = 0;
    var cells = COLS.map(function(col){
      var v = row[col] || 0;
      rowTotal += v;
      colTotal[col] += v;
      var color = v < 0 ? 'color:var(--signal)' : v > 0 ? '' : 'color:var(--muted)';
      return '<td class="r" style="font-family:var(--mono);font-size:13px;'+color+'">'+(v!==0?fmt(v):'—')+'</td>';
    }).join('');
    var totalColor = rowTotal < 0 ? 'color:var(--signal)' : 'color:var(--up)';
    return '<tr>'+
      '<td class="ink">'+escHtml(fname)+'</td>'+
      cells+
      '<td class="r" style="font-family:var(--mono);font-size:13px;font-weight:600;background:var(--canvas-dim,#f5f5f3);'+totalColor+'">'+fmt(rowTotal)+'</td>'+
      '</tr>';
  }).join('');

  var grandTotal = colTotal['เงินสด']+colTotal['เงินฝากธนาคาร']+colTotal['เงินฝากส่วนราชการผู้เบิก'];
  tfoot.innerHTML = '<tr class="sum-row">'+
    '<td><strong>รวมทั้งหมด</strong></td>'+
    COLS.map(function(col){
      return '<td class="r"><strong style="font-family:var(--mono)">'+fmt(colTotal[col])+'</strong></td>';
    }).join('')+
    '<td class="r" style="background:var(--canvas-dim,#f5f5f3)"><strong style="font-family:var(--mono);color:var(--up)">'+fmt(grandTotal)+'</strong></td>'+
    '</tr>';

  if(info) info.textContent = 'เงินคงเหลือ ณ วันนี้ — ปีงบประมาณ '+(CYbe||'—')+' ('+funds.length+' หมวด)';
}

// ---------- PROC DROPDOWN HELPERS ----------
let financeFormYear = null;
let financeBudgetSnapshot;
let procurementWithdrawal;
let financeSaving = false;

function financeRowInYear(rows,id,yearId){
  return rows.find(row=>String(row.id)===String(id)&&String(row.year_id)===String(yearId));
}

function syncFinanceProjectFromProcurement(){
  syncFinDocNoRequiredHint();
  const procurement = document.getElementById('finProcItem').value;
  if(!procurement || financeFormYear!==CY) return;
  const item=financeRowInYear(PROC,procurement,financeFormYear);
  if(item?.project_id && financeRowInYear(PROJECTS,item.project_id,financeFormYear)){
    document.getElementById('finProject').value=item.project_id;
  }
}

function syncFinDocNoRequiredHint(){
  var req = document.getElementById('finDocNoReq');
  if(!req) return;
  var type = document.getElementById('finType')?.value;
  var procVal = document.getElementById('finProcItem')?.value;
  var need = Boolean(procurementWithdrawal || (type === 'จ่าย' && procVal));
  req.style.display = need ? 'inline' : 'none';
}

function friendlyBudgetError(err){
  var msg = String(err && err.message ? err.message : err || '');
  if(msg.includes('invalid_payment_fields')) return 'ข้อมูลการเบิกจ่ายไม่ครบถ้วน กรุณาตรวจสอบ: วันที่, หมวดเงิน, ที่เก็บเงิน, จำนวนเงิน (ทศนิยมไม่เกิน 2 ตำแหน่ง) และเลขเอกสาร/เลขใบเบิก';
  if(msg.includes('payment_date_outside_budget_year')) return 'วันที่เบิกจ่ายอยู่นอกช่วงปีงบประมาณที่เลือก (1 ต.ค. – 30 ก.ย.) กรุณาตรวจสอบวันที่อีกครั้ง';
  if(msg.includes('payment_fund_unavailable')) return 'หมวดเงินที่เลือกไม่พร้อมใช้งาน กรุณาเลือกหมวดเงินใหม่';
  if(msg.includes('procurement_payment_state_changed')) return 'ข้อมูลรายการถูกแก้ไขระหว่างทำรายการ กรุณารีเฟรชแล้วลองใหม่';
  if(msg.includes('linked_payment_requires_review')) return 'รายการนี้มีข้อมูลการเบิกจ่ายเชื่อมอยู่ กรุณาแก้ไขผ่านหน้าการเงิน';
  if(msg.includes('budget_project_required')) return 'กรุณาผูกโครงการให้รายการพัสดุนี้ก่อนทำรายการเบิกจ่าย';
  return msg;
}

// แสดง/ซ่อน finProcGroup ตาม transaction type
function toggleFinProcGroup(){
  var type  = document.getElementById('finType').value;
  var group = document.getElementById('finProcGroup');
  if(!group) return;
  if(type === 'จ่าย'){
    group.style.display = 'block';
    populateProcDropdown();
  } else {
    group.style.display = 'none';
    document.getElementById('finProcItem').value = '';
  }
  syncFinDocNoRequiredHint();
}

// เติม dropdown รายการพัสดุ กรองตาม project ที่เลือก (ถ้ามี)
function populateProcDropdown(){
  var projId = document.getElementById('finProject').value;
  var sel    = document.getElementById('finProcItem');
  if(!sel) return;
  var prevVal = sel.value;
  var items = PROC.filter(function(i){ return String(i.year_id)===String(financeFormYear) && (!projId || String(i.project_id) === String(projId)); });
  sel.innerHTML = '<option value="">— ไม่ระบุ —</option>';
  // แยกกลุ่ม: รอเบิก ก่อน แล้วค่อย เบิกแล้ว
  var pending = items.filter(function(i){ return i.withdraw_status === 'ยังไม่เบิก'; });
  var done    = items.filter(function(i){ return i.withdraw_status === 'เบิกแล้ว'; });
  function addOpt(i){
    var o = document.createElement('option');
    o.value = i.id;
    var label = 'จ.'+i.seq+' '+i.type+' — '+i.title;
    if(i.withdraw_status === 'เบิกแล้ว') label += ' ✓';
    o.textContent = label;
    sel.appendChild(o);
  }
  pending.forEach(addOpt);
  if(pending.length && done.length){
    var sep = document.createElement('option'); sep.disabled = true; sep.textContent = '── เบิกแล้ว ──'; sel.appendChild(sep);
  }
  done.forEach(addOpt);
  // คงรายการพัสดุที่เลือกไว้หากยังอยู่ในรายการหลังสร้าง option ใหม่ (กันค่าหายเมื่อกดปุ่มจ่ายซ้ำหรือเปลี่ยนโครงการ)
  if(prevVal && items.some(function(i){ return String(i.id) === String(prevVal); })){
    sel.value = prevVal;
  }
}

// ---------- TYPE TOGGLE ----------
function setWithdrawalControlsLocked(locked){
  var lock = Boolean(locked);
  var projEl = document.getElementById('finProject');
  var procEl = document.getElementById('finProcItem');
  if(projEl) projEl.disabled = lock;
  if(procEl) procEl.disabled = lock;
  if(document.querySelectorAll){
    document.querySelectorAll('.fin-type-btn').forEach(function(btn){ btn.disabled = lock; });
    document.querySelectorAll('[data-ui-click="saveFinanceTransaction"][data-ui-arg="true"]').forEach(function(btn){ btn.hidden = lock; });
  }
}

function setFinType(val){
  if(procurementWithdrawal && val !== 'จ่าย') return;
  document.getElementById('finType').value = val;
  var colors = {รับ:'var(--up)',จ่าย:'var(--signal)',ยอดยกมา:'var(--slate)'};
  var bgs = {รับ:'rgba(var(--up-rgb),.12)',จ่าย:'rgba(var(--signal-rgb),.1)',ยอดยกมา:'rgba(var(--slate-rgb),.1)'}; // ใช้ตัวแปร CSS ไม่ hardcode ตรงๆ กันพื้นหลังจางหายตอน dark mode
  document.querySelectorAll('.fin-type-btn').forEach(function(btn){
    var v = btn.dataset.val;
    var active = (v===val);
    btn.style.border = '1.5px solid '+(active?colors[v]:'var(--dust)');
    btn.style.background = active?bgs[v]:'transparent';
    btn.style.color = active?colors[v]:'var(--slate)';
    btn.style.fontWeight = active?'600':'400';
  });
  toggleFinProcGroup();
}

// ---------- FORM OPEN/CLOSE ----------
function openFinanceForm(id){
  const editing=Boolean(id && id!=='undefined');
  const tx=editing?financeRowInYear(FINANCE_TRANSACTIONS,id,CY):null;
  if(editing && (!tx ||
     (tx.project_id&&!financeRowInYear(PROJECTS,tx.project_id,CY)) ||
     (tx.procurement_id&&!financeRowInYear(PROC,tx.procurement_id,CY)))){
    appNotify('เปิดรายการไม่ได้ เพราะไม่พบข้อมูลอ้างอิงในปีงบที่เลือก กรุณาตรวจปีงบและโหลดข้อมูลใหม่');
    return;
  }
  financeFormYear=CY;
  procurementWithdrawal=null;
  setWithdrawalControlsLocked(false);
  financeBudgetSnapshot=typeof BudgetActions!=='undefined'&&BudgetActions.enabled()?{
    expense:tx&&{...tx}, purchases:new Map(PROC.map(item=>[String(item.id),{...item}]))
  }:null;
  var overlay = document.getElementById('finOverlay');
  var title   = document.getElementById('finFormTitle');
  document.getElementById('finEditId').value = '';

  // เติม fund_categories dropdown
  var sel = document.getElementById('finFund');
  sel.innerHTML = '<option value="">— เลือกหมวดเงิน —</option>';
  FUND_CATEGORIES.forEach(function(f){
    var o = document.createElement('option');
    o.value = f.id; o.textContent = f.name;
    sel.appendChild(o);
  });

  // เติม project dropdown
  var psel = document.getElementById('finProject');
  psel.innerHTML = '<option value="">— ไม่ระบุ —</option>';
  PROJECTS.filter(p=>String(p.year_id)===String(financeFormYear)).forEach(function(p){
    var o = document.createElement('option');
    o.value = p.id; o.textContent = p.name;
    psel.appendChild(o);
  });

  if(editing){
    // mode: edit
    title.textContent = 'แก้ไขรายการ';
    if(tx){
      document.getElementById('finEditId').value    = tx.id;
      document.getElementById('finDate').value      = tx.transaction_date||'';
      setFinType(tx.transaction_type||'รับ');
      document.getElementById('finFund').value      = tx.fund_category_id||'';
      document.getElementById('finHolding').value   = tx.holding_type||'เงินสด';
      document.getElementById('finAmount').value    = tx.amount||'';
      document.getElementById('finDocNo').value     = tx.document_no||'';
      document.getElementById('finDesc').value      = tx.description||'';
      document.getElementById('finProject').value   = tx.project_id||'';
      document.getElementById('finRemark').value    = tx.remark||'';
      // procurement link
      toggleFinProcGroup();
      if(tx.procurement_id) document.getElementById('finProcItem').value = tx.procurement_id;
      syncFinDocNoRequiredHint();
    }
  } else {
    // mode: add
    title.textContent = 'เพิ่มรายการรับ-จ่าย';
    document.getElementById('finDate').value    = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    setFinType('รับ');
    document.getElementById('finFund').value    = '';
    var savedHolding = localStorage.getItem('fin_last_holding');
    document.getElementById('finHolding').value = ['เงินสด','เงินฝากธนาคาร','เงินฝากส่วนราชการผู้เบิก'].includes(savedHolding) ? savedHolding : 'เงินฝากธนาคาร';
    document.getElementById('finAmount').value  = '';
    document.getElementById('finDocNo').value   = '';
    document.getElementById('finDesc').value    = '';
    document.getElementById('finProject').value = '';
    document.getElementById('finRemark').value  = '';
    toggleFinProcGroup();
  }

  overlay.classList.add('open');
}

function closeFinanceForm(){
  financeFormYear=null;
  financeBudgetSnapshot=null;
  procurementWithdrawal=null;
  setWithdrawalControlsLocked(false);
  document.getElementById('finOverlay').classList.remove('open');
}

// Same finance form, with the procurement item fixed by the register action.
function openBudgetWithdrawal(item){
  openFinanceForm();
  procurementWithdrawal={...item};
  setFinType('จ่าย');
  document.getElementById('finProcItem').value=String(item.id);
  syncFinanceProjectFromProcurement();
  document.getElementById('finFund').value=matchFundCategory(item.budget_source)||'';
  document.getElementById('finAmount').value=item.amount;
  document.getElementById('finDesc').value=item.title;
  setWithdrawalControlsLocked(true);
  syncFinDocNoRequiredHint();
  document.getElementById('finDocNo').focus();
}

async function writeLinkedFinance(payload,previous){
  if(!financeBudgetSnapshot) throw new Error('กรุณาเปิดฟอร์มใหม่เพื่อใช้คำสั่งบันทึกรุ่นนี้');
  const {procurement_id:targetId}=payload;
  // A withdrawal belongs to the item opened from the register, not the expense editor's lookup.
  if(procurementWithdrawal){
    if(previous || String(targetId||'')!==String(procurementWithdrawal.id) || String(payload.project_id||'')!==String(procurementWithdrawal.project_id||'')){
      throw new Error('กรุณาเลือกพัสดุและโครงการเดิมที่เปิดจากทะเบียน');
    }
    return BudgetActions.write('withdraw',{
      ...BudgetActions.references(procurementWithdrawal),project_id:procurementWithdrawal.project_id,
      ...BudgetActions.paymentFields(payload)
    });
  }
  const linkedId=previous?.procurement_id;
  const lookupKey=linkedId!=null&&linkedId!==''?String(linkedId):(targetId!=null&&targetId!==''?String(targetId):'');
  const item=lookupKey?financeBudgetSnapshot.purchases.get(lookupKey):null;
  const old=financeBudgetSnapshot.expense;
  if(!item || (previous && (!old || String(old.id)!==String(previous.id) || old.updated_at!==previous.updated_at))){
    throw new Error('ข้อมูลรายการเปลี่ยนแล้ว กรุณาโหลดล่าสุดและเปิดฟอร์มใหม่');
  }
  if(!previous){
    return BudgetActions.write('record',{...BudgetActions.references(item),...BudgetActions.paymentFields(payload)});
  }
  if(!linkedId||!targetId){
    // The link action retains the existing expense. Never discard edits the user typed.
    for(const field of ['transaction_date','transaction_type','fund_category_id','holding_type','amount','document_no','description','remark']){
      const same=field==='amount'?Number(payload[field])===Number(old[field]):(payload[field]||'')===(old[field]||'');
      if(!same) throw new Error('กรุณาเปลี่ยนลิงก์โดยใช้รายละเอียดรายจ่ายเดิม หากต้องแก้ยอดหรือรายละเอียดให้บันทึกแยก');
    }
    if(!targetId && payload.project_id!==old.project_id){
      throw new Error('การปลดลิงก์จะคงโครงการเดิมและยังนับยอดรายจ่าย กรุณาตรวจโครงการเดิม');
    }
    if(!confirm(targetId?'ผูกพัสดุโดยใช้รายจ่ายเดิมและยอดเดิมหรือไม่?':'ปลดลิงก์พัสดุและคงรายจ่ายไว้ในยอดเดิมหรือไม่?')) return false;
    return BudgetActions.write(targetId?'attach':'detach',BudgetActions.references(item,old));
  }
  const target=financeBudgetSnapshot.purchases.get(String(targetId));
  if(!target) throw new Error('รายการปลายทางเปลี่ยนแล้ว กรุณาเปิดฟอร์มใหม่');
  return BudgetActions.write('edit',{
    ...BudgetActions.references(item,old),target_procurement_id:targetId,
    ...(targetId!==linkedId&&{target_procurement_version:target.updated_at}),
    ...BudgetActions.paymentFields(payload)
  });
}

// ---------- SAVE ----------
async function saveFinanceTransaction(keepOpen){
  if(financeSaving) return;
  if(!adminGuard()) return;
  const useBudgetApi=typeof BudgetActions!=='undefined'&&BudgetActions.enabled();
  if(!canEditModule(useBudgetApi&&procurementWithdrawal?'procurement':'finance')){
    appNotify('คุณไม่มีสิทธิ์แก้ไขรายการนี้');
    return;
  }
  if(financeFormYear===null || financeFormYear!==CY){
    appNotify('ปีงบเปลี่ยนแล้ว กรุณาปิดและเปิดฟอร์มใหม่ก่อนบันทึก');
    return;
  }
  var editId  = document.getElementById('finEditId').value;
  var date    = document.getElementById('finDate').value;
  var type    = document.getElementById('finType').value;
  var fundId  = document.getElementById('finFund').value;
  var holding = document.getElementById('finHolding').value;
  var amount  = parseFloat(document.getElementById('finAmount').value);
  var docNo   = document.getElementById('finDocNo').value.trim();
  var desc    = document.getElementById('finDesc').value.trim();
  var projId  = document.getElementById('finProject').value;
  var remark  = document.getElementById('finRemark').value.trim();
  var procId  = (type === 'จ่าย') ? (document.getElementById('finProcItem').value || null) : null;

  if(!date)                      return appNotify('กรุณาเลือกวันที่');
  if(!fundId)                    return appNotify('กรุณาเลือกหมวดเงิน');
  if(!['เงินสด','เงินฝากธนาคาร','เงินฝากส่วนราชการผู้เบิก'].includes(holding)){
    document.getElementById('finHolding')?.focus();
    return appNotify('กรุณาเลือกที่เก็บเงิน');
  }
  if(isNaN(amount)||amount<=0)   return appNotify('กรุณาระบุจำนวนเงินที่ถูกต้อง');
  if(Math.round(amount*100)/100 !== amount){
    document.getElementById('finAmount')?.focus();
    return appNotify('จำนวนเงินต้องมีทศนิยมไม่เกิน 2 ตำแหน่ง');
  }

  const previous = editId ? financeRowInYear(FINANCE_TRANSACTIONS,editId,financeFormYear) : null;
  if(editId&&!previous) return appNotify('รายการเดิมไม่อยู่ในปีงบที่เลือก กรุณาโหลดข้อมูลใหม่');
  const willBeLinked = useBudgetApi && (procurementWithdrawal || procId || previous?.procurement_id);
  if(willBeLinked && !docNo){
    document.getElementById('finDocNo')?.focus();
    return appNotify('กรุณาระบุเลขเอกสาร / เลขใบเบิก ก่อนบันทึกการเบิกจ่ายพัสดุ');
  }
  if(procId){
    const item=financeRowInYear(PROC,procId,financeFormYear);
    if(!item) return appNotify('รายการพัสดุไม่อยู่ในปีงบที่เลือก กรุณาเลือกใหม่');
    if(item.project_id){
      if(projId && projId!==item.project_id) return appNotify('โครงการไม่ตรงกับรายการพัสดุ กรุณาตรวจข้อมูลก่อนบันทึก');
      if(!projId && (!previous || previous.procurement_id!==procId)) projId=item.project_id;
    }
  }
  if(projId&&!financeRowInYear(PROJECTS,projId,financeFormYear)){
    return appNotify('โครงการไม่อยู่ในปีงบที่เลือก กรุณาเลือกใหม่');
  }

  var payload = {
    year_id:          financeFormYear,
    transaction_date: date,
    transaction_type: type,
    fund_category_id: fundId,
    holding_type:     holding,
    amount:           amount,
    document_no:      docNo   || null,
    description:      desc    || '',
    project_id:       projId  || null,
    procurement_id:   procId,
    remark:           remark  || null
  };

  financeSaving = true;
  show('loadingOverlay','flex');
  try{
    const linked=useBudgetApi&&(procurementWithdrawal||procId||previous?.procurement_id);
    if(linked){
      if(await writeLinkedFinance(payload,previous)===false) return;
    } else if(useBudgetApi){
      const opened=financeBudgetSnapshot?.expense;
      if(editId&&(!opened||opened.id!==previous.id||opened.updated_at!==previous.updated_at)){
        throw new Error('ข้อมูลรายการเปลี่ยนแล้ว กรุณาโหลดล่าสุดและเปิดฟอร์มใหม่');
      }
      await BudgetActions.financeGeneral('save',payload.year_id,{
        ...(opened&&{id:opened.id,version:opened.updated_at}),
        type:payload.transaction_type,project_id:payload.project_id,...BudgetActions.paymentFields(payload)
      });
    } else {
      if(editId){
        // ถ้าเปลี่ยน proc item — ต้อง revert อันเก่าก่อน
        var oldProcId = previous.procurement_id;
        if(oldProcId && oldProcId !== procId){
          await RPC('fn_update_procurement_withdraw', { p_id: oldProcId, ...currentAuthParams(), p_status:'ยังไม่เบิก', p_withdraw_no:null });
          var oldItem = PROC.find(function(i){ return i.id===oldProcId; });
          if(oldItem){ oldItem.withdraw_status='ยังไม่เบิก'; oldItem.withdraw_no=null; }
        }
        await RPC('fn_save_finance_transaction', {
          p_id: editId, ...currentAuthParams(),
          p_year_id: payload.year_id, p_transaction_date: payload.transaction_date, p_transaction_type: payload.transaction_type,
          p_fund_category_id: payload.fund_category_id, p_project_id: payload.project_id, p_procurement_id: payload.procurement_id,
          p_holding_type: payload.holding_type, p_document_no: payload.document_no, p_description: payload.description,
          p_amount: payload.amount, p_remark: payload.remark
        });
      } else {
        await RPC('fn_save_finance_transaction', {
          p_id: null, ...currentAuthParams(),
          p_year_id: payload.year_id, p_transaction_date: payload.transaction_date, p_transaction_type: payload.transaction_type,
          p_fund_category_id: payload.fund_category_id, p_project_id: payload.project_id, p_procurement_id: payload.procurement_id,
          p_holding_type: payload.holding_type, p_document_no: payload.document_no, p_description: payload.description,
          p_amount: payload.amount, p_remark: payload.remark
        });
      }
      // auto-update withdraw_status ของ procurement item
      if(procId){
        var docVal = docNo || null;
        await RPC('fn_update_procurement_withdraw', { p_id: procId, ...currentAuthParams(), p_status:'เบิกแล้ว', p_withdraw_no: docVal });
        var procItem = PROC.find(function(i){ return i.id===procId; });
        if(procItem){ procItem.withdraw_status='เบิกแล้ว'; procItem.withdraw_no=docVal; }
      }
    }
    localStorage.setItem('fin_last_holding', holding);
    FINANCE_LOADED = false;
    if(!useBudgetApi || typeof BudgetActions.canReadFinance!=='function' || BudgetActions.canReadFinance()){
      await loadFinanceData();
    }
    await loadAll();
    if(FIN_TAB==='transactions' && (!useBudgetApi || typeof BudgetActions.canReadFinance!=='function' || BudgetActions.canReadFinance())) loadTransactions();
    if(keepOpen && !procurementWithdrawal){
      // รีเซ็ตฟอร์มแต่ไม่ปิด — กรอกต่อเนื่องได้
      if(useBudgetApi){
        financeBudgetSnapshot={expense:null,purchases:new Map(PROC.map(item=>[String(item.id),{...item}]))};
        document.getElementById('finProcItem').value = '';
      }
      document.getElementById('finEditId').value = '';
      document.getElementById('finAmount').value = '';
      document.getElementById('finDocNo').value  = '';
      document.getElementById('finDesc').value   = '';
      document.getElementById('finRemark').value = '';
      document.getElementById('finAmount').focus();
    } else {
      closeFinanceForm();
    }
  }catch(e){
    appNotify('บันทึกไม่สำเร็จ: '+friendlyBudgetError(e));
  }finally{
    financeSaving = false;
    hide('loadingOverlay');
  }
}

// ---------- DELETE ----------
function deleteFinanceTransaction(id){
  PENDING_DEL = {type:'finance_transaction', id: id};
  if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
    const expense=financeRowInYear(FINANCE_TRANSACTIONS,id,CY);
    const item=expense?.procurement_id&&financeRowInYear(PROC,expense.procurement_id,CY);
    PENDING_DEL.expense=expense&&{...expense};
    PENDING_DEL.procurement=item&&{...item};
  }
  document.getElementById('confirmMsg').textContent = 'ต้องการลบรายการนี้ออกจากระบบ?';
  document.getElementById('confirmOverlay').classList.add('open');
}
