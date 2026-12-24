// =====================================================================
// IMPORT CSV — นำเข้าข้อมูลพัสดุ
// =====================================================================
// รองรับ CSV ที่ download จาก Google Drive (Google Sheets → File → Download → CSV)
// หรือ CSV ที่ export ออกจากระบบนี้โดยตรง
//
// คอลัมน์ที่คาดหวัง (ตาม export format):
// ลำดับ | ประเภท | รายการ | โครงการ | ผู้รับผิดชอบ | วันที่รายงาน | วงเงิน (บาท) | สถานะ | เลขใบเบิก | หมายเหตุ

var IMPORT_ROWS = []; // เก็บ rows ที่ parse แล้วรอ confirm

// ---------- เปิด/ปิด modal ----------
function openImportModal(){
  IMPORT_ROWS = [];
  document.getElementById('importFile').value = '';
  document.getElementById('importPreview').innerHTML = '<p style="color:var(--muted);font-size:13px">เลือกไฟล์ CSV เพื่อดูตัวอย่างข้อมูล</p>';
  document.getElementById('importConfirmBtn').style.display = 'none';
  document.getElementById('importStatus').textContent = '';
  document.getElementById('importOverlay').classList.add('open');
}
function closeImportModal(){
  document.getElementById('importOverlay').classList.remove('open');
}

// ---------- parse CSV ----------
function parseCSVText(text){
  // ตัด BOM ถ้ามี
  if(text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  const rows=[];
  let cols=[], cell='', quoted=false, line=1, startLine=1;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){cell+='"';i++;}
      else quoted=!quoted;
    } else if(ch===','&&!quoted){
      cols.push(cell.trim());
      cell='';
    } else if(ch==='\n'||ch==='\r'){
      if(ch==='\r'&&text[i+1]==='\n') i++;
      if(quoted){
        cell+='\n';
      } else {
        cols.push(cell.trim());
        if(cols.some(Boolean)) rows.push({cells:cols,line:startLine});
        cols=[];
        cell='';
        startLine=line+1;
      }
      line++;
    } else {
      cell+=ch;
    }
  }
  if(quoted) throw new Error('แถว '+startLine+' เครื่องหมายคำพูดใน CSV ปิดไม่ครบ');
  cols.push(cell.trim());
  if(cols.some(Boolean)) rows.push({cells:cols,line:startLine});
  return rows;
}

// ---------- อ่านไฟล์และแสดง preview ----------
function onImportFileChange(input){
  IMPORT_ROWS = [];
  var file = input.files[0];
  if(!file) return;

  var status = document.getElementById('importStatus');
  document.getElementById('importConfirmBtn').style.display = 'none';
  status.textContent = 'กำลังอ่านไฟล์...';

  var reader = new FileReader();
  reader.onload = function(e){
    if(input.files[0]!==file) return;
    try{
      var rows = parseCSVText(e.target.result);
      if(rows.length < 2){
        status.textContent = '❌ ไฟล์ว่างหรือมีแค่ header';
        return;
      }

      var header = rows[0].cells;
      var dataRows = rows.slice(1);

      if(!dataRows.length){
        status.textContent = '❌ ไม่พบข้อมูล (มีแค่ header)';
        return;
      }

      // map index จาก header
      var idx = {
        seq:    _colIdx(header, ['ลำดับ','seq','จ.']),
        type:   _colIdx(header, ['ประเภท','type']),
        title:  _colIdx(header, ['รายการ','title']),
        proj:   _colIdx(header, ['โครงการ','project']),
        person: _colIdx(header, ['ผู้รับผิดชอบ','person']),
        date:   _colIdx(header, ['วันที่รายงาน','report_date','วันที่']),
        amount: _colIdx(header, ['วงเงิน','amount','จำนวนเงิน']),
        status: _colIdx(header, ['สถานะ','withdraw_status']),
        wdNo:   _colIdx(header, ['เลขใบเบิก','withdraw_no']),
        remark: _colIdx(header, ['หมายเหตุ','remark'])
      };

      if(idx.title < 0){
        status.textContent = '❌ ไม่พบคอลัมน์ "รายการ" — ตรวจสอบ format CSV';
        return;
      }

      // parse เป็น objects
      const validated=dataRows.map(({cells,line})=>{
        const get=key=>cells[idx[key]]??'';
        const invalid=field=>{throw new Error('แถว '+line+' กรุณาตรวจช่อง '+field);};
        const seqText=get('seq').replace(/^จ\.\s*/,'');
        const seq=seqText===''?0:Number(seqText);
        if(get('seq')&&(!/^\d+$/.test(seqText)||seq<1||seq>2147483647)) invalid('ลำดับที่');
        const type=get('type')||'จัดซื้อ';
        if(!['จัดซื้อ','จัดจ้าง'].includes(type)) invalid('ประเภท');
        const title=get('title');
        if(!title) invalid('รายการ');
        const projectName=get('proj');
        const projectId=_findProjId(projectName);
        const project=PROJECTS.find(p=>p.id===projectId);
        if(!project||String(project.year_id)!==String(CY)) invalid('โครงการของปีงบประมาณที่เลือก');
        const rawAmount=get('amount');
        if(rawAmount&&!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?|\.\d{1,2})$/.test(rawAmount)) invalid('วงเงิน');
        const amount=Number(rawAmount.replace(/,/g,''));
        if(amount>=1e12) invalid('วงเงิน');
        const rawDate=get('date');
        const date=_parseDate(rawDate);
        if(rawDate&&!date) invalid('วันที่รายงาน');
        if(!['','ยังไม่เบิก','รอเบิก','รอดำเนินการเบิก'].includes(get('status'))) invalid('สถานะการเบิก');
        if(get('wdNo')) invalid('เลขที่ใบเบิกของรายการรอเบิก');
        return {
          sourceLine:line,seq,type,title,project_name:projectName,project_id:projectId,
          person:get('person'),report_date:date,amount,withdraw_status:'ยังไม่เบิก',
          withdraw_no:null,remark:get('remark')
        };
      });
      IMPORT_ROWS=validated;
      _renderImportPreview(IMPORT_ROWS);
      status.textContent = 'พบ '+IMPORT_ROWS.length+' รายการ (จาก '+dataRows.length+' แถว) — โครงการครบทุกแถว';
      document.getElementById('importConfirmBtn').style.display = 'inline-block';

    }catch(err){
      status.textContent = '❌ อ่านไฟล์ไม่ได้: '+err.message;
    }
  };
  reader.readAsText(file, 'UTF-8');
}

function _colIdx(header, aliases){
  for(var i=0;i<header.length;i++){
    var h = header[i].toLowerCase();
    for(var j=0;j<aliases.length;j++){
      if(h.includes(aliases[j].toLowerCase())) return i;
    }
  }
  return -1;
}

function _findProjId(name){
  if(!name) return null;
  var normalizedName = _normalizeProjectName(name);
  var p = PROJECTS.find(function(p){ return _normalizeProjectName(p.name) === normalizedName; });
  return p ? p.id : null;
}

function _normalizeProjectName(name){
  return String(name || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

function _getUnmatchedProjectRows(rows){
  return rows.filter(function(row){ return !row.project_id; });
}

function _parseDate(raw){
  if(!raw) return null;
  const slash=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(raw);
  const iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if(!slash&&!iso) return null;
  let year=Number(slash?slash[3]:iso[1]);
  const month=Number(slash?slash[2]:iso[2]);
  const day=Number(slash?slash[1]:iso[3]);
  if(slash&&slash[3].length===2) year+=2500;
  if(slash&&year>2400) year-=543;
  if(year<1||month<1||month>12||day<1) return null;
  const leap=year%4===0&&(year%100!==0||year%400===0);
  const monthDays=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  if(day>monthDays[month-1]) return null;
  return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}

function _renderImportPreview(rows){
  // แสดงแถวที่ต้องแก้ก่อน เพื่อไม่ให้ unmatched project ซ่อนอยู่หลัง 5 แถวแรก
  var unmatched = _getUnmatchedProjectRows(rows);
  var matched = rows.filter(function(row){ return row.project_id; });
  var preview = unmatched.concat(matched).slice(0,5);
  var target = document.getElementById('importPreview');
  var wrap = document.createElement('div');
  wrap.style.overflowX = 'auto';
  var table = document.createElement('table');
  table.style.cssText = 'font-size:12px;width:100%';
  var thead = document.createElement('thead');
  var headRow = document.createElement('tr');
  headRow.style.background = 'var(--canvas)';
  ['ลำดับ','ประเภท','รายการ','โครงการ','วงเงิน','สถานะ'].forEach(function(label, index){
    var th = document.createElement('th');
    th.textContent = label;
    th.style.cssText = 'padding:6px 10px;text-align:'+(index===4?'right':'left')+(index===2?';min-width:160px':'');
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);
  var tbody = document.createElement('tbody');
  preview.forEach(function(r){
    var projOK = r.project_id ? '✅' : (r.project_name ? '⚠️ ไม่พบ' : '—');
    var values = ['จ.'+r.seq, r.type, r.title, projOK+' '+(r.project_name||''), fmt(r.amount), r.withdraw_status];
    var tr = document.createElement('tr');
    tr.style.borderTop = '1px solid rgba(0,0,0,.06)';
    values.forEach(function(value, index){
      var td = document.createElement('td');
      td.textContent = String(value??'');
      td.style.cssText = 'padding:5px 10px'+(index===3?';font-size:11px':'')+(index===4?';text-align:right;font-family:var(--mono)':'')+(index===0?';font-family:var(--mono)':'');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  target.replaceChildren(wrap);
  if(unmatched.length){
    var warning = document.createElement('p');
    warning.style.cssText = 'font-size:12px;color:var(--signal);margin-top:8px;font-weight:700';
    warning.textContent = 'ต้องแก้โครงการ '+unmatched.length+' รายการก่อนนำเข้า';
    target.appendChild(warning);
  }
  if(rows.length>5){
    var more = document.createElement('p');
    more.style.cssText = 'font-size:11px;color:var(--muted);margin-top:6px';
    more.textContent = '... และอีก '+(rows.length-5)+' รายการ';
    target.appendChild(more);
  }
}

function _hasWithdrawalRows(rows){
  return rows.some(row => row.withdraw_status !== 'ยังไม่เบิก' || String(row.withdraw_no ?? '').trim() !== '');
}

// ---------- ยืนยัน import ----------
async function confirmImport(){
  if(!adminGuard()) return;
  if(!canEditModule('procurement')){ appNotify('คุณไม่มีสิทธิ์นำเข้าข้อมูลพัสดุ'); return; }
  if(!IMPORT_ROWS.length){ appNotify('ไม่มีข้อมูลที่จะนำเข้า'); return; }
  const importYear=CY;
  const rows=IMPORT_ROWS.slice();
  if(_hasWithdrawalRows(rows)){
    document.getElementById('importStatus').textContent = 'ยกเลิกการนำเข้า: ใช้ไฟล์รายการรอเบิกเท่านั้น';
    appNotify('ยังนำเข้าไม่ได้: พบรายการเบิกแล้วหรือเลขใบเบิก');
    return;
  }

  // Defense in depth: ปุ่มถูกซ่อนเมื่อ preview ไม่ผ่าน แต่ห้ามพึ่ง UI อย่างเดียว
  // เพราะฟังก์ชันยังอาจถูกเรียกจาก console หรือ state เปลี่ยนก่อนกดยืนยัน
  var unmatchedProjects = _getUnmatchedProjectRows(rows);
  if(unmatchedProjects.length){
    document.getElementById('importStatus').textContent = '❌ ยกเลิกการนำเข้า: ต้องระบุโครงการให้ครบทุกแถว';
    appNotify('ยังนำเข้าไม่ได้: กรุณาระบุโครงการให้ครบทุกแถว');
    return;
  }
  const allowedProjects=new Set(PROJECTS.filter(project=>String(project.year_id)===String(importYear))
    .map(project=>String(project.id)));
  if(rows.some(row=>!allowedProjects.has(String(row.project_id)))){
    document.getElementById('importStatus').textContent='ยกเลิกการนำเข้า: พบโครงการต่างปีหรือถูกแก้ไข';
    appNotify('พบโครงการที่ไม่อยู่ในปีงบประมาณที่เลือก กรุณาเปิดไฟล์เพื่อตรวจใหม่');
    return;
  }

  var status = document.getElementById('importStatus');
  var btn    = document.getElementById('importConfirmBtn');
  btn.disabled = true;
  btn.textContent = 'กำลังนำเข้า...';
  show('loadingOverlay','flex');

  if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
    try {
      const result=await BudgetActions.importPending(importYear,rows.map((r,i)=>({
        seq:r.seq||(i+1),type:r.type,title:r.title,project_id:r.project_id,
        person:r.person||null,budget_source:null,report_date:r.report_date||null,
        amount:r.amount||0,withdraw_status:r.withdraw_status,withdraw_no:r.withdraw_no||null,remark:r.remark||null
      })));
      status.textContent='นำเข้าสำเร็จ '+result.items.length+' รายการ';
      await loadAll();
      setTimeout(closeImportModal,1500);
    } catch(error) {
      const line=rows[error.row-1]?.sourceLine??error.row;
      status.textContent='ตรวจผลการนำเข้า: '+(line?'แถว '+line+' ':'')+error.message;
    } finally {
      hide('loadingOverlay');
      btn.disabled=false;
      btn.textContent='นำเข้าข้อมูล';
    }
    return;
  }

  var ok = 0; var fail = 0; var refreshMessage = '';
  var authP = currentAuthParams();
  for(var i=0; i<rows.length; i++){
    var r = rows[i];
    if(!r.title) continue;
    try{
      await RPC('fn_save_procurement_item', {
        p_id: null, ...authP,
        p_year_id: importYear, p_seq: r.seq || (i+1), p_type: r.type, p_title: r.title,
        p_project_id: r.project_id, p_person: r.person || null, p_budget_source: null,
        p_report_date: r.report_date || null, p_amount: r.amount || 0,
        p_withdraw_status: r.withdraw_status, p_withdraw_no: r.withdraw_no || null, p_remark: r.remark || null
      });
      ok++;
    }catch(e){
      fail++;
      if(e.message === 'budget_client_refresh_required'){
        refreshMessage = ' ระบบหยุดนำเข้า กรุณาโหลดหน้าใหม่และตรวจรายการที่บันทึกแล้วก่อนลองอีกครั้ง';
        break;
      }
    }
  }

  hide('loadingOverlay');
  btn.disabled = false;
  btn.textContent = 'นำเข้าข้อมูล';

  status.textContent = 'นำเข้าสำเร็จ '+ok+' รายการ'+(fail?' (ล้มเหลว '+fail+')':'')+refreshMessage;

  if(ok > 0){
    await loadAll();
    if(!refreshMessage) setTimeout(closeImportModal, 1500);
  }
}

// =====================================================================
// IMPORT EXCEL — นำเข้าข้อมูลการเงิน (ยอดยกมา) จากไฟล์ xlsx
// =====================================================================
// อ่าน sheet "เงินคงเหลือประจำวัน":
//   header: ประเภท | เงินสด | เงินฝากธนาคาร | เงินฝากส่วนราชการผู้เบิก | รวม
//   สร้าง finance_transactions ประเภท "ยอดยกมา" แยกตาม fund × holding_type

var IMPORT_EXCEL_ROWS = [];

// ---------- เปิด/ปิด ----------
function openImportExcelModal(){
  IMPORT_EXCEL_ROWS = [];
  document.getElementById('importExcelFile').value = '';
  document.getElementById('importExcelDate').value = _defaultYodYokDate();
  document.getElementById('importExcelPreview').innerHTML = '<p style="color:var(--muted);font-size:13px">เลือกไฟล์ Excel เพื่อดูตัวอย่าง</p>';
  document.getElementById('importExcelConfirmBtn').style.display = 'none';
  document.getElementById('importExcelStatus').textContent = '';
  document.getElementById('importExcelOverlay').classList.add('open');
}
function closeImportExcelModal(){
  document.getElementById('importExcelOverlay').classList.remove('open');
}

// วันเริ่มต้นปีงบ = 1 ต.ค. ของปี ค.ศ. (CYbe - 543)
function _defaultYodYokDate(){
  var be = CYbe || 2569;
  var ce = be - 543 - 1; // ปีงบ 2569 เริ่ม ต.ค. 2025
  return ce + '-10-01';
}

// ---------- keyword match fund name → fund_category_id ----------
var _FUND_KEY_MAP = [
  {keys:['บริจาค','กรุงไทย'],           code:'donation-ktb'},
  {keys:['บริจาค','ธ.ก.ส'],             code:'donation-baac'}, // ธ.ก.ส. (มีจุด)
  {keys:['บริจาค','ธกส'],               code:'donation-baac'}, // ธกส (ไม่มีจุด)
  {keys:['โครงการลูกเสือ','ลูกเสือสำรอง'], code:'scout-project'},
  {keys:['ลูกเสือ','บำรุง'],             code:'scout'},       // บำรุงลูกเสือ
  {keys:['รายหัว'],                      code:'per-head'},     // ครอบคลุมทั้ง จัดการเรียน และ จัดการศึกษา
  {keys:['หนังสือเรียน'],               code:'textbook'},
  {keys:['อุปกรณ์การเรียน'],            code:'supplies'},
  {keys:['เครื่องแบบ'],                 code:'uniform'},
  {keys:['กิจกรรมพัฒนา'],              code:'activity'},
  {keys:['พัฒนาฯ'],                     code:'activity'},     // ค่ากิจกรรมพัฒนาฯ (ตัวย่อ)
  {keys:['กสศ'],                        code:'eef'},
  {keys:['ยากจนพิเศษ'],                code:'eef'},
  {keys:['ปัจจัยพื้นฐาน','ยากจน'],     code:'poor-student'},
  {keys:['อาหารกลางวัน'],              code:'lunch'},
  {keys:['ประกันสัญญา'],               code:'guarantee'},
  {keys:['ภาษีหัก'],                    code:'withholding-tax'},
  {keys:['หลักประกันสุขภาพ'],          code:'health-local'},
  {keys:['อบต'],                        code:'health-local'},
  {keys:['รายได้แผ่นดิน'],             code:'state-revenue'},
];

function _matchFund(excelName){
  if(!excelName) return null;
  var n = excelName.toLowerCase().replace(/\s+/g,' ').trim();
  // ลอง exact match ก่อน
  var exact = FUND_CATEGORIES.find(function(f){ return f.name.toLowerCase()===n; });
  if(exact) return exact.id;
  // keyword match
  for(var i=0;i<_FUND_KEY_MAP.length;i++){
    var rule = _FUND_KEY_MAP[i];
    var hit  = rule.keys.every(function(k){ return n.includes(k.toLowerCase()); });
    if(hit){
      var cat = FUND_CATEGORIES.find(function(f){ return f.code===rule.code; });
      if(cat) return cat.id;
    }
  }
  return null;
}

// ---------- อ่านไฟล์ ----------
function onExcelFileChange(input){
  var file = input.files[0];
  if(!file) return;
  var status = document.getElementById('importExcelStatus');
  if(!window.XLSX){
    status.textContent = 'กำลังเตรียมตัวอ่านไฟล์ Excel...';
    if(window.LazyVendor && LazyVendor.ensureXlsx){
      LazyVendor.ensureXlsx().then(function(){
        _readExcelFile(file, status);
      }).catch(function(){
        status.textContent = '';
        appNotify('โหลดตัวอ่านไฟล์ Excel ไม่สำเร็จ กรุณารีเฟรชหน้าแล้วลองใหม่');
      });
      return;
    }
    appNotify('ยังโหลด SheetJS ไม่สำเร็จ กรุณารีเฟรชหน้า');
    return;
  }
  _readExcelFile(file, status);
}

function _readExcelFile(file, status){
  status.textContent = 'กำลังอ่านไฟล์...';

  var reader = new FileReader();
  reader.onload = function(e){
    try{
      var wb = XLSX.read(e.target.result, {type:'array'});

      // หา sheet เงินคงเหลือประจำวัน
      var sheetName = wb.SheetNames.find(function(n){ return n.includes('เงินคงเหลือ'); });
      if(!sheetName) sheetName = wb.SheetNames[0];

      var ws   = wb.Sheets[sheetName];
      var data = XLSX.utils.sheet_to_json(ws, {header:1, defval:null});

      // row 0 = header: ประเภท | เงินสด | เงินฝากธนาคาร | เงินฝากส่วนราชการผู้เบิก | รวม
      var COLS = ['เงินสด','เงินฝากธนาคาร','เงินฝากส่วนราชการผู้เบิก'];
      var rows = [];

      for(var r=1; r<data.length; r++){
        var row  = data[r];
        var name = row[0] ? String(row[0]).trim() : '';
        if(!name || name==='-') continue;

        // หยุดที่ row "รวม" — ถัดจากนี้คือ section บัญชีธนาคาร (reconciliation) ไม่ใช่หมวดเงิน
        if(name==='รวม') break;

        // skip header/group rows (ไม่มีตัวเลขเลย)
        var hasVal = [row[1],row[2],row[3]].some(function(v){ return v!==null && v!=='-' && v!=='' && !isNaN(Number(v)); });
        if(!hasVal) continue;

        var fundId = _matchFund(name);
        [row[1],row[2],row[3]].forEach(function(val, ci){
          if(val===null || val==='-' || val==='' || isNaN(Number(val))) return;
          var amt = Number(val);
          if(amt===0) return;
          rows.push({
            fund_name:    name,
            fund_id:      fundId,
            holding_type: COLS[ci],
            amount:       amt,
            matched:      !!fundId
          });
        });
      }

      if(!rows.length){
        status.textContent = '❌ ไม่พบข้อมูลใน sheet "'+sheetName+'"';
        return;
      }

      IMPORT_EXCEL_ROWS = rows;
      _renderExcelPreview(rows, sheetName);
      var unmatched = rows.filter(function(r){ return !r.matched; }).length;
      status.textContent = 'พบ '+rows.length+' รายการ'+(unmatched?' (⚠️ ไม่จับคู่หมวด '+unmatched+' รายการ)':'');
      document.getElementById('importExcelConfirmBtn').style.display = 'inline-block';
    }catch(err){
      status.textContent = '❌ อ่านไฟล์ไม่ได้: '+err.message;
    }
  };
  reader.readAsArrayBuffer(file);
}

function _renderExcelPreview(rows, sheetName){
  var target = document.getElementById('importExcelPreview');
  var summary = document.createElement('p');
  summary.style.cssText = 'font-size:11px;color:var(--muted);margin-bottom:8px';
  summary.appendChild(document.createTextNode('Sheet: '));
  var strong = document.createElement('strong');
  strong.textContent = String(sheetName??'');
  summary.appendChild(strong);
  summary.appendChild(document.createTextNode(' — แสดง '+Math.min(rows.length,8)+'/'+rows.length+' รายการ'));
  var wrap = document.createElement('div');
  wrap.style.overflowX = 'auto';
  var table = document.createElement('table');
  table.style.cssText = 'font-size:12px;width:100%';
  var thead = document.createElement('thead');
  var headRow = document.createElement('tr');
  headRow.style.background = 'var(--canvas)';
  ['หมวดเงิน (Excel)','จับคู่กับ','ที่เก็บเงิน','ยอดยกมา (บาท)'].forEach(function(label, index){
    var th = document.createElement('th');
    th.textContent = label;
    th.style.cssText = 'padding:5px 10px;text-align:'+(index===3?'right':'left');
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);
  var tbody = document.createElement('tbody');
  rows.slice(0,8).forEach(function(r){
    var cat = r.fund_id ? FUND_CATEGORIES.find(function(f){ return f.id===r.fund_id; }) : null;
    var tr = document.createElement('tr');
    tr.style.borderTop = '1px solid rgba(0,0,0,.06)';
    var values = [r.fund_name, cat ? '✅ '+cat.name : '⚠️ ไม่พบ', r.holding_type, fmt(r.amount)];
    values.forEach(function(value, index){
      var td = document.createElement('td');
      td.textContent = String(value??'');
      td.style.cssText = 'padding:5px 10px'+(index===0?';font-size:11px':'')+(index===1?';color:'+(cat?'var(--up)':'var(--signal)'):'')+(index===3?';text-align:right;font-family:var(--mono)':'');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  target.replaceChildren(summary, wrap);
  if(rows.length>8){
    var more = document.createElement('p');
    more.style.cssText = 'font-size:11px;color:var(--muted);margin-top:6px';
    more.textContent = '... และอีก '+(rows.length-8)+' รายการ';
    target.appendChild(more);
  }
}

// ---------- ยืนยัน import ----------
async function confirmExcelImport(){
  if(!adminGuard()) return;
  var matched = IMPORT_EXCEL_ROWS.filter(function(r){ return r.fund_id; });
  if(!matched.length){ appNotify('ไม่มีรายการที่จับคู่หมวดเงินได้'); return; }

  var date    = document.getElementById('importExcelDate').value;
  if(!date){ appNotify('กรุณาระบุวันที่ยอดยกมา'); return; }

  var btn    = document.getElementById('importExcelConfirmBtn');
  var status = document.getElementById('importExcelStatus');
  btn.disabled = true; btn.textContent = 'กำลังนำเข้า...';
  show('loadingOverlay','flex');

  var ok=0; var fail=0; var firstErr='';
  var authP = currentAuthParams();
  for(var i=0; i<matched.length; i++){
    var r = matched[i];
    try{
      if(typeof BudgetActions!=='undefined'&&BudgetActions.enabled()){
        await BudgetActions.financeGeneral('save',CY,{
          date,type:'ยอดยกมา',fund_id:r.fund_id,holding:r.holding_type,amount:r.amount,
          description:'ยอดยกมา (นำเข้าจาก Excel)',remark:'import: '+r.fund_name
        });
      } else {
        await RPC('fn_save_finance_transaction', {
          p_id: null, ...authP,
          p_year_id: CY, p_transaction_date: date, p_transaction_type: 'ยอดยกมา',
          p_fund_category_id: r.fund_id, p_project_id: null, p_procurement_id: null,
          p_holding_type: r.holding_type, p_document_no: null,
          p_description: 'ยอดยกมา (นำเข้าจาก Excel)', p_amount: r.amount, p_remark: 'import: '+r.fund_name
        });
      }
      ok++;
    }catch(e){ fail++; if(!firstErr) firstErr = e.message; }
  }

  hide('loadingOverlay');
  btn.disabled=false; btn.textContent='นำเข้าข้อมูล';
  var msg = ok ? '✅ นำเข้าสำเร็จ '+ok+' รายการ' : '';
  if(fail) msg += (msg?' | ':'')+'❌ ล้มเหลว '+fail+' รายการ';
  if(firstErr) msg += ' — '+firstErr;
  status.textContent = msg;

  if(ok>0){
    FINANCE_LOADED = false;
    await loadFinanceData();
    setTimeout(closeImportExcelModal, 1500);
  }
}
