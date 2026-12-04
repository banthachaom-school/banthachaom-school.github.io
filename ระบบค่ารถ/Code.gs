// ============================================================
// ระบบเก็บค่ารถนักเรียน — โรงเรียนบ้านท่าชะอม
// แชร์ Google Sheet เล่มเดียวกับระบบออมทรัพย์ (อ่านชีต "นักเรียน")
// เก็บข้อมูลรายเทอม / รีเซตทุกเทอม + บันทึกเงินนอกถาวร
// ============================================================

// สลับเป็น true เมื่อขึ้นชุด R0 (Login กลาง + Signed Gateway) ทั้งโรงเรียน
const REQUIRE_SIGNED_GATEWAY = false;
const SHEET_ID    = '1_FiMepObJroO52keUyznmYCnygfNKVGta7LFA3-bVQM';
const SCHOOL_NAME = 'โรงเรียนบ้านท่าชะอม';

const GRADES = ['อ.2','อ.3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6'];

const THAI_MONTHS = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];

// ----- ตั้งค่าค่ารถ -----
const FARE_PER_MONTH = 100;
const TERM_MONTHS = {
  '1': ['มิ.ย.','ก.ค.','ส.ค.','ก.ย.'],   // เทอม 1 = 4 เดือน = 400
  '2': ['พ.ย.','ธ.ค.','ม.ค.','ก.พ.']    // เทอม 2 = 4 เดือน = 400
};

// ชื่อชีต
const SH_STUDENTS = 'นักเรียน';     // แชร์กับระบบออมทรัพย์ (อ่านอย่างเดียว)
const SH_RIDERS   = 'คนนั่งรถ';      // รายชื่อคนที่นั่งรถ + สายรถ (อยู่ถาวร)
const SH_FARE     = 'ค่ารถ';         // บันทึกการจ่ายรายเดือน (1 แถว = 1 เดือนที่จ่าย)
const SH_EXTERNAL = 'บันทึกเงินนอก'; // ledger ถาวร — รีเซตเทอมแล้วไม่หาย
const SH_AUDIT    = 'ค่ารถ_audit';   // append-only: actor/request/action/ผลลัพธ์

// ============================================================
// ENTRY POINT
// ============================================================
function doGet(e) {
  if (REQUIRE_SIGNED_GATEWAY) return jsonResponse_({ ok: false, error: 'ต้องเรียกผ่านระบบ Portal ที่ล็อกอินแล้ว' });
  return handleRequest(e);
}
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  let params = {};
  let action = '';
  let result;
  try {
    if (e && e.postData && e.postData.contents) {
      params = requireGateway_(e);
    } else if (!REQUIRE_SIGNED_GATEWAY && e && e.parameter && e.parameter.action) {
      params = Object.assign({}, e.parameter);
      params._requestId = String(params.requestId || '');
      params._actorId = 'direct-school-user';
      params._actorName = 'direct';
      params._capabilities = ['transport:admin'];
      params._allowedGrades = GRADES.slice();
    } else {
      throw new Error('unauthorized');
    }
    action = params.action || '';
    requireTransportCapability_(params, action);
    switch(action) {
      case 'getConfig':       result = getConfig(); break;
      case 'getBootstrap':    result = getBootstrap(params); break;
      case 'getGradeSummary': result = getGradeSummary(params); break;
      case 'getRiders':       result = getRiders(params); break;
      case 'setRider':        result = setRider(params); break;
      case 'setRoute':        result = setRoute(params); break;
      case 'getFareGrid':     result = getFareGrid(params); break;
      case 'payMonth':        result = payMonth(params); break;
      case 'unpayMonth':      result = unpayMonth(params); break;
      case 'payTerm':         result = payTerm(params); break;
      case 'getDashboard':    result = getDashboard(params); break;
      case 'recordExternal':  result = recordExternal(params); break;
      case 'getExternalLog':  result = getExternalLog(params); break;
      case 'deleteExternal':  result = deleteExternal(params); break;
      case 'initSheets':      result = initSheets(params); break;
      default: result = { ok: false, error: 'Unknown action: ' + action };
    }
  } catch(err) {
    result = { ok: false, error: err.message };
  }
  return jsonResponse_(result);
}

function jsonResponse_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

// Browser ไม่รู้ secret และเรียก GAS ตรงไม่ได้: Edge Function ตรวจ Supabase JWT/assignment
// แล้วส่ง envelope ที่เซ็น HMAC มาให้ GAS เท่านั้น
function requireGateway_(e) {
  if (!e || !e.postData || !e.postData.contents) throw new Error('unauthorized');
  const env = JSON.parse(e.postData.contents);
  const secret = PropertiesService.getScriptProperties().getProperty('GATEWAY_HMAC_SECRET');
  if (!secret) throw new Error('gateway is not configured');
  const ts = Number(env.ts);
  const nonce = String(env.nonce || '');
  const requestId = String(env.requestId || '');
  const actorId = String(env.actorId || '');
  const action = String(env.action || '');
  const payloadJson = String(env.payloadJson || '{}');
  const contextJson = String(env.contextJson || '{}');
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000 ||
      !/^[A-Za-z0-9_-]{16,120}$/.test(nonce) || !/^[A-Za-z0-9_-]{8,120}$/.test(requestId) ||
      !/^[0-9a-f-]{36}$/i.test(actorId) || !action) throw new Error('unauthorized');
  const payloadHash = base64Url_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payloadJson, Utilities.Charset.UTF_8));
  const contextHash = base64Url_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, contextJson, Utilities.Charset.UTF_8));
  const canonical = [ts, nonce, requestId, actorId, action, payloadHash, contextHash].join('\n');
  const expected = base64Url_(Utilities.computeHmacSha256Signature(canonical, secret, Utilities.Charset.UTF_8));
  if (!constantTimeEqual_(expected, String(env.signature || ''))) throw new Error('unauthorized');

  const nonceLock = LockService.getScriptLock();
  if (!nonceLock.tryLock(10000)) throw new Error('ระบบกำลังตรวจคำขออื่น กรุณาลองใหม่');
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('gw_nonce_' + nonce)) throw new Error('replay');
    cache.put('gw_nonce_' + nonce, '1', 600);
  } finally { nonceLock.releaseLock(); }

  const payload = JSON.parse(payloadJson);
  const context = JSON.parse(contextJson);
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') throw new Error('invalid payload');
  payload.action = action;
  payload._requestId = requestId;
  payload._actorId = actorId;
  payload._actorName = String(context.actorName || '').slice(0, 160);
  payload._capabilities = Array.isArray(context.capabilities) ? context.capabilities.map(String) : [];
  payload._allowedGrades = Array.isArray(context.allowedGrades) ? context.allowedGrades.map(String) : [];
  return payload;
}

function requireTransportCapability_(p, action) {
  const readActions = ['getConfig','getBootstrap','getGradeSummary','getRiders','getFareGrid','getDashboard'];
  const writeActions = ['setRider','setRoute','payMonth','unpayMonth','payTerm'];
  const adminActions = ['getExternalLog','recordExternal','deleteExternal','initSheets'];
  const caps = p._capabilities || [];
  const isAdmin = caps.indexOf('transport:admin') >= 0;
  if (action === 'initSheets' && !isAdmin) throw new Error('forbidden');
  if ((action === 'getExternalLog' || action === 'recordExternal' || action === 'deleteExternal') && !isAdmin) throw new Error('forbidden');
  if (readActions.indexOf(action) >= 0 && !isAdmin && caps.indexOf('transport:read') < 0) throw new Error('forbidden');
  if (writeActions.indexOf(action) >= 0 && !isAdmin && caps.indexOf('transport:write') < 0) throw new Error('forbidden');
  if (readActions.indexOf(action) < 0 && writeActions.indexOf(action) < 0 && adminActions.indexOf(action) < 0) throw new Error('forbidden');
}

function isTransportAdmin_(p) {
  return (p._capabilities || []).indexOf('transport:admin') >= 0;
}

function assertGradeScope_(p, grade) {
  if (isTransportAdmin_(p)) return;
  if (!grade || (p._allowedGrades || []).indexOf(String(grade)) < 0) throw new Error('forbidden grade');
}

function assertStudentScope_(p, ss, studentId) {
  if (isTransportAdmin_(p)) return;
  const student = readRoster(ss).filter(function(s) { return s.id === String(studentId); })[0];
  if (!student) throw new Error('student not found');
  assertGradeScope_(p, student.grade);
}

function base64Url_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function constantTimeEqual_(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i % Math.max(a.length,1)) ^ b.charCodeAt(i % Math.max(b.length,1)));
  return diff === 0;
}

// ============================================================
// CONFIG / ROLE
// ============================================================
function getConfig() {
  return {
    ok: true,
    school: SCHOOL_NAME,
    grades: GRADES,
    farePerMonth: FARE_PER_MONTH,
    termMonths: TERM_MONTHS,
    currentYear: thaiYear()
  };
}

// ============================================================
// INIT SHEETS — สร้างชีตของระบบค่ารถ (ไม่แตะชีตออมทรัพย์)
// ============================================================
function initSheets(p) {
  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p || {}, 'initSheets');
    if (replay) return replay;
    const result = initSheetsUnlocked_();
    appendAudit_(p || {}, 'initSheets', SHEET_ID, {}, result);
    return result;
  });
}

// เรียกจาก mutation ที่ถือ ScriptLock อยู่แล้วเท่านั้น เพื่อไม่ขอ lock ซ้อน
function initSheetsUnlocked_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  let r = ss.getSheetByName(SH_RIDERS);
  if (!r) {
    r = ss.insertSheet(SH_RIDERS);
    r.getRange(1,1,1,6).setValues([['นักเรียน_id','ชื่อ','ชั้น','สายรถ','วันที่เพิ่ม','เดือนที่นั่ง']]);
    styleHeader(r, 6); r.setFrozenRows(1); r.setColumnWidth(2, 180);
  } else {
    // migrate: ถ้ายังไม่มีคอลัมน์ "สายรถ" ให้แทรกที่ตำแหน่ง 4
    let hd = r.getRange(1,1,1,r.getLastColumn()).getValues()[0].map(x => String(x).trim());
    if (hd.indexOf('สายรถ') < 0) {
      r.insertColumnBefore(4);
      r.getRange(1,4).setValue('สายรถ');
      styleHeader(r, Math.max(5, r.getLastColumn()));
      hd = r.getRange(1,1,1,r.getLastColumn()).getValues()[0].map(x => String(x).trim());
    }
    // migrate: ถ้ายังไม่มีคอลัมน์ "เดือนที่นั่ง" ให้เพิ่มต่อท้าย (คอลัมน์ 6)
    if (hd.indexOf('เดือนที่นั่ง') < 0) {
      const nextCol = Math.max(6, r.getLastColumn() + 1);
      r.getRange(1, nextCol).setValue('เดือนที่นั่ง');
      styleHeader(r, nextCol);
    }
  }

  if (!ss.getSheetByName(SH_FARE)) {
    const s = ss.insertSheet(SH_FARE);
    s.getRange(1,1,1,7).setValues([['id','นักเรียน_id','ปีการศึกษา','เทอม','เดือน','จำนวนเงิน','วันที่']]);
    styleHeader(s, 7); s.setFrozenRows(1);
  }
  if (!ss.getSheetByName(SH_EXTERNAL)) {
    const s = ss.insertSheet(SH_EXTERNAL);
    s.getRange(1,1,1,7).setValues([['id','ปีการศึกษา','เทอม','รายการ','จำนวนเงิน','วันที่บันทึก','หมายเหตุ']]);
    styleHeader(s, 7); s.setFrozenRows(1); s.setColumnWidth(4, 200); s.setColumnWidth(7, 200);
  }
  if (!ss.getSheetByName(SH_AUDIT)) {
    const s = ss.insertSheet(SH_AUDIT);
    s.getRange(1,1,1,8).setValues([['เวลา','request_id','actor_id','actor_name','action','target','detail','outcome']]);
    styleHeader(s, 8); s.setFrozenRows(1);
  }
  return { ok: true, message: 'สร้าง/ตรวจชีตระบบค่ารถสำเร็จ (คนนั่งรถ, ค่ารถ, บันทึกเงินนอก)' };
}

function styleHeader(sheet, cols) {
  sheet.getRange(1,1,1,cols)
    .setFontWeight('bold').setBackground('#1C1917').setFontColor('#FFFFFF');
}

// ============================================================
// ROSTER (อ่านชีต "นักเรียน" ของระบบออมทรัพย์)
// ============================================================
function lazySpreadsheet_() {
  let ss = null;
  return function() { if (!ss) ss = SpreadsheetApp.openById(SHEET_ID); return ss; };
}
function resolveSs_(ssOrFn) { return typeof ssOrFn === 'function' ? ssOrFn() : ssOrFn; }

// อ่านรายชื่อนักเรียน + cache 5 นาที (ชีตนี้ระบบค่ารถไม่ได้แก้ ออมทรัพย์เป็นคนแก้)
function readRoster(ss, skipCache) {
  const cache = CacheService.getScriptCache();
  if (!skipCache) {
    const hit = cache.get('cf_roster');
    if (hit) { try { return JSON.parse(hit); } catch(e) {} }
  }

  const sheet = resolveSs_(ss).getSheetByName(SH_STUDENTS);
  if (!sheet) return [];
  const all = sheet.getDataRange().getValues();
  if (all.length < 2) return [];
  const headers = all[0].map(h => String(h).trim());
  function find(names) {
    for (var n of names) { var i = headers.indexOf(n); if (i >= 0) return i; }
    return -1;
  }
  const iId    = find(['id']);
  const iName  = find(['ชื่อ-สกุล','ชื่อ สกุล','ชื่อ']);
  const iGrade = find(['ชั้นปัจจุบัน','ชั้น']);
  const iStat  = find(['สถานะ']);
  const iRoll  = find(['เลขที่']); // คอลัมน์เลขที่ — ต่อท้ายชีตโดยระบบออมทรัพย์ (ระบบค่ารถอ่านอย่างเดียว)
  const list = all.slice(1)
    .filter(r => r[iId])
    .filter(r => iStat < 0 || String(r[iStat] || '').trim() !== 'จบการศึกษา')
    .map(r => ({
      id:    String(r[iId]),
      name:  iName  >= 0 ? String(r[iName]  || '') : '',
      grade: iGrade >= 0 ? String(r[iGrade] || '') : '',
      rollNo: iRoll >= 0 ? String(r[iRoll]  || '') : ''
    }));
  try { cache.put('cf_roster', JSON.stringify(list), 360); } catch(e) {}
  return list;
}

function gradeOrderVal(g) {
  var i = GRADES.indexOf(g);
  return i < 0 ? 99 : i;
}

// เรียงตามเลขที่ก่อน (แบบเดียวกับระบบออมทรัพย์) — คนไม่มีเลขที่ตกท้ายสุด เรียงชื่อแทน
function cmpByRoll(a, b) {
  var ra = parseInt(a.rollNo, 10), rb = parseInt(b.rollNo, 10);
  var raOk = a.rollNo !== '' && a.rollNo != null && !isNaN(ra);
  var rbOk = b.rollNo !== '' && b.rollNo != null && !isNaN(rb);
  if (raOk && rbOk) return ra - rb;
  if (raOk && !rbOk) return -1;
  if (!raOk && rbOk) return 1;
  return a.name.localeCompare(b.name, 'th');
}

// ============================================================
// RIDERS — เลือกคนที่นั่งรถ + สายรถ + เดือนที่นั่งรายเทอม (optional)
// อ่านคืน {sid: {route:'...', termMonthsMap:{'2569-1':['ก.ค.']}}}
// ============================================================
function parseTermMonthsMap_(raw) {
  const s = String(raw || '').trim();
  if (!s || s === 'ALL') return {};
  try {
    const obj = JSON.parse(s);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
  } catch (e) {}
  return {};
}

function resolveActiveMonths_(rider, year, term, termMonths) {
  const all = (termMonths || []).slice();
  if (!rider || !rider.termMonthsMap) return all;
  const key = String(year) + '-' + String(term);
  const custom = rider.termMonthsMap[key];
  if (!Array.isArray(custom)) return all;
  const set = {};
  custom.forEach(function(m) { set[String(m)] = true; });
  return all.filter(function(m) { return !!set[m]; });
}

function readRiders(ss, skipCache) {
  const cache = CacheService.getScriptCache();
  if (!skipCache) {
    const hit = cache.get('cf_riders');
    if (hit) { try { return JSON.parse(hit); } catch(e) {} }
  }

  const sheet = resolveSs_(ss).getSheetByName(SH_RIDERS);
  const map = {};
  if (!sheet) return map;
  const all = sheet.getDataRange().getValues();
  if (all.length < 2) return map;
  const hd = all[0].map(h => String(h).trim());
  const iId     = hd.indexOf('นักเรียน_id') >= 0 ? hd.indexOf('นักเรียน_id') : 0;
  const iRoute  = hd.indexOf('สายรถ');
  const iMonths = hd.indexOf('เดือนที่นั่ง');
  all.slice(1).forEach(r => {
    if (r[iId]) {
      map[String(r[iId])] = {
        route: iRoute >= 0 ? String(r[iRoute] || '') : '',
        termMonthsMap: iMonths >= 0 ? parseTermMonthsMap_(r[iMonths]) : {}
      };
    }
  });
  try { cache.put('cf_riders', JSON.stringify(map), 360); } catch(e) {}
  return map;
}

function getRiders(p) {
  if (!isTransportAdmin_(p)) assertGradeScope_(p, p.grade);
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const roster = readRoster(ss);
  const riders = readRiders(ss);

  let list = roster.map(s => ({
    id: s.id, name: s.name, grade: s.grade, rollNo: s.rollNo,
    rides: !!riders[s.id],
    route: riders[s.id] ? riders[s.id].route : ''
  }));
  if (p.grade) list = list.filter(s => s.grade === p.grade);
  if (p.onlyRiders === '1') list = list.filter(s => s.rides);
  list.sort((a, b) => {
    var g = gradeOrderVal(a.grade) - gradeOrderVal(b.grade);
    return g !== 0 ? g : cmpByRoll(a, b);
  });
  return { ok: true, students: list };
}

function ensureRidersMonthsCol_(sheet) {
  const hd = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(x => String(x).trim());
  let col = hd.indexOf('เดือนที่นั่ง') + 1;
  if (col < 1) {
    col = Math.max(6, sheet.getLastColumn() + 1);
    sheet.getRange(1, col).setValue('เดือนที่นั่ง');
    styleHeader(sheet, col);
  }
  return col;
}

function parseRiderMonthsParam_(rawMonths, termMonths) {
  if (rawMonths === undefined || rawMonths === null || rawMonths === '') return { has: false, value: null };
  if (String(rawMonths) === 'ALL') return { has: true, value: 'ALL' };
  let arr = Array.isArray(rawMonths) ? rawMonths : null;
  if (!arr) {
    try { arr = JSON.parse(String(rawMonths)); } catch (e) { return { error: 'รูปแบบเดือนไม่ถูกต้อง' }; }
  }
  if (!Array.isArray(arr)) return { error: 'รูปแบบเดือนไม่ถูกต้อง' };
  if (!arr.length) return { has: true, value: [] };
  const valid = termMonths.filter(function(m) { return arr.indexOf(m) >= 0; });
  if (!valid.length) return { error: 'เดือนไม่อยู่ในเทอมนี้' };
  return { has: true, value: valid.length === termMonths.length ? 'ALL' : valid };
}

function setRider(p) {
  if (!p.studentId) return { ok: false, error: 'ไม่ระบุนักเรียน' };
  const reqRides = String(p.rides) === '1' || String(p.rides) === 'true';
  const route = String(p.route || '');
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const termMonths = TERM_MONTHS[term] || [];
  const mp = parseRiderMonthsParam_(p.months, termMonths);
  if (mp.error) return { ok: false, error: mp.error };
  const rides = reqRides && !(Array.isArray(mp.value) && mp.value.length === 0);

  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'setRider');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    assertStudentScope_(p, ss, p.studentId);
    let sheet = ss.getSheetByName(SH_RIDERS);
    if (!sheet) { initSheetsUnlocked_(); sheet = ss.getSheetByName(SH_RIDERS); }
    const monthsCol = ensureRidersMonthsCol_(sheet);
    const sid = String(p.studentId);
    const data = sheet.getDataRange().getValues();
    let rowIdx = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === sid) { rowIdx = i + 1; break; }
    }
    let activeMonthsOut = termMonths.slice();
    const key = year + '-' + term;
    if (rides) {
      let existingMap = rowIdx > 0 ? parseTermMonthsMap_(data[rowIdx - 1][monthsCol - 1]) : {};
      let shouldWriteMonths = mp.has;
      // เด็กที่เพิ่งเริ่มขึ้นรถในเทอม 2 ไม่ควรไปโผล่เป็นค้างชำระย้อนหลังในเทอม 1
      if (rowIdx < 0 && term === '2') {
        existingMap[year + '-1'] = [];
        shouldWriteMonths = true;
      }
      if (mp.value === 'ALL') {
        delete existingMap[key];
      } else if (Array.isArray(mp.value)) {
        existingMap[key] = mp.value;
        activeMonthsOut = mp.value.slice();
      } else if (Array.isArray(existingMap[key]) && existingMap[key].length === 0) {
        delete existingMap[key];
        shouldWriteMonths = true;
      } else if (Array.isArray(existingMap[key])) {
        activeMonthsOut = resolveActiveMonths_({ termMonthsMap: existingMap }, year, term, termMonths);
      }
      const serialized = Object.keys(existingMap).length ? JSON.stringify(existingMap) : '';
      if (rowIdx < 0) {
        const roster = readRoster(ss);
        const info = roster.filter(s => s.id === sid)[0] || { name: '', grade: '' };
        const newRow = new Array(Math.max(6, monthsCol)).fill('');
        newRow[0] = sid; newRow[1] = info.name; newRow[2] = info.grade;
        newRow[3] = route; newRow[4] = thaiDate(new Date());
        newRow[monthsCol - 1] = serialized;
        sheet.appendRow(newRow);
      } else {
        if (route) sheet.getRange(rowIdx, 4).setValue(route);
        if (shouldWriteMonths) sheet.getRange(rowIdx, monthsCol).setValue(serialized);
      }
    } else if (rowIdx > 0) {
      // บันทึกเป็น [] เฉพาะเทอมปัจจุบันเพื่อรักษาประวัติและเดือนที่นั่งของเทอมอื่นไว้
      let existingMap = parseTermMonthsMap_(data[rowIdx - 1][monthsCol - 1]);
      existingMap[key] = [];
      sheet.getRange(rowIdx, monthsCol).setValue(JSON.stringify(existingMap));
      activeMonthsOut = [];
    } else {
      activeMonthsOut = [];
    }
    SpreadsheetApp.flush();
    try { CacheService.getScriptCache().remove('cf_riders'); } catch(e) {}
    const result = { ok: true, studentId: sid, rides: rides, route: route, activeMonths: activeMonthsOut };
    appendAudit_(p, 'setRider', sid, { rides: rides, route: route, months: mp.value }, result);
    return result;
  });
}

function setRoute(p) {
  if (!p.studentId) return { ok: false, error: 'ไม่ระบุนักเรียน' };
  const route = String(p.route || '');
  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'setRoute');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    assertStudentScope_(p, ss, p.studentId);
    let sheet = ss.getSheetByName(SH_RIDERS);
    if (!sheet) { initSheetsUnlocked_(); sheet = ss.getSheetByName(SH_RIDERS); }
    const sid = String(p.studentId);
    const data = sheet.getDataRange().getValues();
    let added = true;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === sid) {
        sheet.getRange(i + 1, 4).setValue(route);
        added = false;
        break;
      }
    }
    if (added) {
      const roster = readRoster(ss);
      const info = roster.filter(s => s.id === sid)[0] || { name: '', grade: '' };
      sheet.appendRow([sid, info.name, info.grade, route, thaiDate(new Date()), '']);
    }
    SpreadsheetApp.flush();
    try { CacheService.getScriptCache().remove('cf_riders'); } catch(e) {}
    const result = { ok: true, studentId: sid, route: route, added: added };
    appendAudit_(p, 'setRoute', sid, { route: route }, result);
    return result;
  });
}

// ============================================================
// GRADE SUMMARY — สำหรับหน้าเลือกชั้น
// ============================================================
function getGradeSummary(p) {
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const getSs = lazySpreadsheet_();
  const roster = readRoster(getSs);
  const riders = readRiders(getSs);
  const paid = readFarePaid(getSs, year, term);
  return buildGradeSummaryData_(p, year, term, roster, riders, paid);
}

function buildGradeSummaryData_(p, year, term, roster, riders, paid) {
  const months = TERM_MONTHS[term] || [];
  const termTotal = months.length * FARE_PER_MONTH;

  const rosterMap = {};
  const g = {};
  GRADES.forEach(x => g[x] = { grade: x, totalStudents: 0, riders: 0, fullyPaid: 0, collected: 0, expected: 0 });
  roster.forEach(s => {
    rosterMap[s.id] = s;
    if (g[s.grade]) g[s.grade].totalStudents++;
  });

  Object.keys(riders).forEach(sid => {
    const s = rosterMap[sid];
    if (!s || !g[s.grade]) return;
    const activeMonths = resolveActiveMonths_(riders[sid], year, term, months);
    if (!activeMonths.length) return;
    const activeSet = {};
    activeMonths.forEach(m => activeSet[m] = true);
    let activePaidCnt = 0;
    months.forEach(m => {
      if (paid[sid] && paid[sid][m] && activeSet[m]) activePaidCnt++;
    });
    g[s.grade].riders++;
    g[s.grade].collected += activePaidCnt * FARE_PER_MONTH;
    g[s.grade].expected  += activeMonths.length * FARE_PER_MONTH;
    if (activeMonths.length > 0 && activePaidCnt === activeMonths.length) g[s.grade].fullyPaid++;
  });

  let visibleGrades = GRADES.map(x => g[x]).filter(x => x.totalStudents > 0);
  if (!isTransportAdmin_(p)) visibleGrades = visibleGrades.filter(x => (p._allowedGrades || []).indexOf(x.grade) >= 0);
  return { ok: true, year, term, termTotal, grades: visibleGrades };
}

// ============================================================
// FARE GRID — ตารางรายชั้น (รวมคนนั่ง/ไม่นั่ง + สายรถ + เดือนที่นั่ง + ติ๊กเดือน)
// ============================================================
function getFareGrid(p) {
  if (!isTransportAdmin_(p)) assertGradeScope_(p, p.grade);
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const months = TERM_MONTHS[term] || [];

  const getSs = lazySpreadsheet_();
  const roster = readRoster(getSs);
  const riders = readRiders(getSs);
  const paid = readFarePaid(getSs, year, term);

  let list = roster.map(s => {
    const activeMonths = riders[s.id] ? resolveActiveMonths_(riders[s.id], year, term, months) : [];
    const isRider = !!riders[s.id] && activeMonths.length > 0;
    const activeSet = {};
    activeMonths.forEach(m => activeSet[m] = true);
    const pm = {};
    let activePaidCnt = 0;
    months.forEach(m => {
      const ok = !!(paid[s.id] && paid[s.id][m]);
      pm[m] = ok;
      if (ok && activeSet[m]) activePaidCnt++;
    });
    return {
      id: s.id, name: s.name, grade: s.grade, rollNo: s.rollNo,
      rides: isRider,
      route: isRider ? riders[s.id].route : '',
      activeMonths: activeMonths,
      months: pm,
      paidCount: activePaidCnt,
      paidAmount: activePaidCnt * FARE_PER_MONTH,
      expectedAmount: activeMonths.length * FARE_PER_MONTH,
      complete: isRider && activeMonths.length > 0 && activePaidCnt === activeMonths.length
    };
  });

  if (p.grade) list = list.filter(s => s.grade === p.grade);
  list.sort((a, b) => {
    var g = gradeOrderVal(a.grade) - gradeOrderVal(b.grade);
    return g !== 0 ? g : cmpByRoll(a, b);
  });

  return { ok: true, year, term, monthList: months, farePerMonth: FARE_PER_MONTH, students: list };
}

function readFarePaid(ss, year, term, skipCache) {
  const cache = CacheService.getScriptCache();
  const key = 'cf_paid_' + year + '_' + term;
  if (!skipCache) {
    const hit = cache.get(key);
    if (hit) { try { return JSON.parse(hit); } catch(e) {} }
  }

  const sheet = resolveSs_(ss).getSheetByName(SH_FARE);
  const paid = {};
  if (!sheet) return paid;
  const all = sheet.getDataRange().getValues();
  all.slice(1).forEach(r => {
    if (!r[0]) return;
    if (String(r[2]) !== String(year)) return;
    if (String(r[3]) !== String(term)) return;
    const sid = String(r[1]), m = String(r[4]);
    if (!paid[sid]) paid[sid] = {};
    paid[sid][m] = true;
  });
  try { cache.put(key, JSON.stringify(paid), 360); } catch(e) {}
  return paid;
}

function payMonth(p) {
  const sid  = String(p.studentId || '');
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const month = String(p.month || '');
  if (!sid || !month) return { ok: false, error: 'ข้อมูลไม่ครบ' };
  if ((TERM_MONTHS[term] || []).indexOf(month) < 0) return { ok: false, error: 'เดือนไม่อยู่ในเทอมนี้' };

  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'payMonth');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    assertStudentScope_(p, ss, sid);
    let sheet = ss.getSheetByName(SH_FARE);
    if (!sheet) { initSheetsUnlocked_(); sheet = ss.getSheetByName(SH_FARE); }
    let result;
    if (isPaid(sheet, sid, year, term, month)) {
      result = { ok: true, already: true, studentId: sid, month: month };
    } else {
      const id = 'F' + Utilities.getUuid();
      sheet.appendRow([id, sid, year, term, month, FARE_PER_MONTH, thaiDate(new Date())]);
      SpreadsheetApp.flush();
      result = { ok: true, id: id, studentId: sid, month: month, amount: FARE_PER_MONTH };
    }
    try { CacheService.getScriptCache().remove('cf_paid_' + year + '_' + term); } catch(e) {}
    appendAudit_(p, 'payMonth', sid + ':' + year + ':' + term + ':' + month,
      { year: year, term: term, month: month }, result);
    return result;
  });
}

function unpayMonth(p) {
  const sid  = String(p.studentId || '');
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const month = String(p.month || '');
  if (!sid || !month) return { ok: false, error: 'ข้อมูลไม่ครบ' };
  if ((TERM_MONTHS[term] || []).indexOf(month) < 0) return { ok: false, error: 'เดือนไม่อยู่ในเทอมนี้' };

  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'unpayMonth');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    assertStudentScope_(p, ss, sid);
    const sheet = ss.getSheetByName(SH_FARE);
    let removed = 0;
    if (sheet) {
      const data = sheet.getDataRange().getValues();
      for (let i = data.length - 1; i >= 1; i--) {
        if (data[i][0] && String(data[i][1]) === sid && String(data[i][2]) === year &&
            String(data[i][3]) === term && String(data[i][4]) === month) {
          sheet.deleteRow(i + 1); removed++;
        }
      }
      SpreadsheetApp.flush();
    }
    try { CacheService.getScriptCache().remove('cf_paid_' + year + '_' + term); } catch(e) {}
    const result = { ok: true, studentId: sid, month: month, removed: removed };
    appendAudit_(p, 'unpayMonth', sid + ':' + year + ':' + term + ':' + month,
      { year: year, term: term, month: month, removed: removed }, result);
    return result;
  });
}

function payTerm(p) {
  const sid  = String(p.studentId || '');
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  if (!sid) return { ok: false, error: 'ไม่ระบุนักเรียน' };
  const termMonths = TERM_MONTHS[term] || [];
  if (!termMonths.length) return { ok: false, error: 'เทอมไม่ถูกต้อง' };

  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'payTerm');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    assertStudentScope_(p, ss, sid);
    let sheet = ss.getSheetByName(SH_FARE);
    if (!sheet) { initSheetsUnlocked_(); sheet = ss.getSheetByName(SH_FARE); }
    const riders = readRiders(ss);
    const months = resolveActiveMonths_(riders[sid], year, term, termMonths);
    if (!months.length) return { ok: false, error: 'นักเรียนไม่ได้เลือกเดือนที่นั่งในเทอมนี้' };
    // อ่านชีตครั้งเดียวหลังได้ lock และเขียนแบบ batch เพื่อลดเวลาถือ ScriptLock
    const data = sheet.getDataRange().getValues();
    const paidMonths = {};
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] &&
          String(data[i][1]) === sid &&
          String(data[i][2]) === year &&
          String(data[i][3]) === term) {
        paidMonths[String(data[i][4])] = true;
      }
    }
    const now = thaiDate(new Date());
    const rowsToAppend = [];
    months.forEach(function(m) {
      if (!paidMonths[m]) {
        rowsToAppend.push(['F' + Utilities.getUuid(), sid, year, term, m, FARE_PER_MONTH, now]);
      }
    });
    if (rowsToAppend.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, 7).setValues(rowsToAppend);
      SpreadsheetApp.flush();
    }
    try { CacheService.getScriptCache().remove('cf_paid_' + year + '_' + term); } catch(e) {}
    const result = { ok: true, studentId: sid, addedMonths: rowsToAppend.length, totalAmount: months.length * FARE_PER_MONTH };
    appendAudit_(p, 'payTerm', sid + ':' + year + ':' + term, { year: year, term: term, months: months }, result);
    return result;
  });
}

function isPaid(sheet, sid, year, term, month) {
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] &&
        String(data[i][1]) === String(sid) &&
        String(data[i][2]) === String(year) &&
        String(data[i][3]) === String(term) &&
        String(data[i][4]) === String(month)) return true;
  }
  return false;
}

// ============================================================
// DASHBOARD — สรุปรายชั้น (เทอมที่เลือก)
// ============================================================
function getDashboard(p) {
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const getSs = lazySpreadsheet_();
  const roster = readRoster(getSs);
  const riders = readRiders(getSs);
  const paid = readFarePaid(getSs, year, term);
  return buildDashboardData_(p, year, term, roster, riders, paid);
}

function buildDashboardData_(p, year, term, roster, riders, paid) {
  const months = TERM_MONTHS[term] || [];
  const termTotal = months.length * FARE_PER_MONTH;

  const rosterMap = {};
  roster.forEach(s => rosterMap[s.id] = s);

  const grades = {};
  GRADES.forEach(g => grades[g] = {
    grade: g, riders: 0, fullyPaid: 0,
    collected: 0, expected: 0, outstanding: 0, students: []
  });

  Object.keys(riders).forEach(sid => {
    const s = rosterMap[sid];
    if (!s || !grades[s.grade]) return;
    const activeMonths = resolveActiveMonths_(riders[sid], year, term, months);
    if (!activeMonths.length) return;
    const activeSet = {};
    activeMonths.forEach(m => activeSet[m] = true);
    let activePaidCnt = 0;
    const pm = {};
    months.forEach(m => {
      const isP = !!(paid[sid] && paid[sid][m]);
      pm[m] = isP;
      if (isP && activeSet[m]) activePaidCnt++;
    });
    const expectedAmt = activeMonths.length * FARE_PER_MONTH;
    const collectedAmt = activePaidCnt * FARE_PER_MONTH;
    const outstandingAmt = Math.max(0, expectedAmt - collectedAmt);
    const complete = activeMonths.length > 0 && activePaidCnt === activeMonths.length;
    const g = grades[s.grade];
    g.riders++;
    g.expected += expectedAmt;
    g.collected += collectedAmt;
    g.outstanding += outstandingAmt;
    if (complete) g.fullyPaid++;
    g.students.push({
      id: sid, name: s.name, rollNo: s.rollNo, route: riders[sid].route,
      activeMonths: activeMonths,
      paidCount: activePaidCnt,
      paidAmount: collectedAmt,
      expectedAmount: expectedAmt,
      outstandingAmount: outstandingAmt,
      complete: complete,
      months: pm
    });
  });

  Object.keys(grades).forEach(g => {
    grades[g].students.sort(cmpByRoll);
  });

  let activeGrades = GRADES.map(g => grades[g]).filter(g => g.riders > 0);
  if (!isTransportAdmin_(p)) activeGrades = activeGrades.filter(g => (p._allowedGrades || []).indexOf(g.grade) >= 0);
  const totals = activeGrades.reduce((acc, g) => {
    acc.riders += g.riders; acc.fullyPaid += g.fullyPaid;
    acc.collected += g.collected; acc.expected += g.expected;
    acc.outstanding += g.outstanding;
    return acc;
  }, { riders: 0, fullyPaid: 0, collected: 0, expected: 0, outstanding: 0 });

  return { ok: true, year, term, monthList: months, farePerMonth: FARE_PER_MONTH, termTotal, grades: activeGrades, totals };
}

// ============================================================
// EXTERNAL LEDGER (บันทึกเงินนอก) — ถาวร ไม่รีเซตตามเทอม
// ============================================================
function recordExternal(p) {
  const amount = parseFloat(p.amount);
  if (isNaN(amount) || amount <= 0) return { ok: false, error: 'จำนวนเงินไม่ถูกต้อง' };
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const note = String(p.note || '');
  const label = String(p.label || ('ค่ารถ เทอม ' + term + '/' + year));

  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'recordExternal');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    let sheet = ss.getSheetByName(SH_EXTERNAL);
    if (!sheet) { initSheetsUnlocked_(); sheet = ss.getSheetByName(SH_EXTERNAL); }
    const id = 'X' + Utilities.getUuid();
    sheet.appendRow([id, year, term, label, amount, thaiDate(new Date()), note]);
    SpreadsheetApp.flush();
    const result = { ok: true, id: id, amount: amount, label: label };
    appendAudit_(p, 'recordExternal', id, { year: year, term: term, amount: amount, label: label }, result);
    return result;
  });
}

function getExternalLog(p) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SH_EXTERNAL);
  if (!sheet) return { ok: true, records: [], total: 0 };
  const all = sheet.getDataRange().getValues().slice(1).filter(r => r[0]);
  let records = all.map(r => ({
    id: String(r[0]), year: String(r[1]), term: String(r[2]),
    label: String(r[3] || ''), amount: parseFloat(r[4]) || 0,
    date: String(r[5] || ''), note: String(r[6] || '')
  }));
  if (p.year) records = records.filter(r => r.year === String(p.year));
  records.reverse();
  const total = records.reduce((s, r) => s + r.amount, 0);
  return { ok: true, records: records, total: total };
}

function deleteExternal(p) {
  if (!p.id) return { ok: false, error: 'ไม่ระบุรายการ' };
  return withMutationLock_(function() {
    const replay = findIdempotentResult_(p, 'deleteExternal');
    if (replay) return replay;
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SH_EXTERNAL);
    if (!sheet) return { ok: false, error: 'ไม่พบชีต' };
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(p.id)) {
        const deleted = { year: String(data[i][1]), term: String(data[i][2]), label: String(data[i][3]), amount: Number(data[i][4]) || 0 };
        sheet.deleteRow(i + 1);
        SpreadsheetApp.flush();
        const result = { ok: true, id: String(p.id) };
        appendAudit_(p, 'deleteExternal', String(p.id), deleted, result);
        return result;
      }
    }
    return { ok: false, error: 'ไม่พบรายการ' };
  });
}

// ============================================================
// BOOTSTRAP — รวม getConfig + getGradeSummary + getDashboard ในคำขอเดียว (อ่านชีตครั้งเดียว)
// ============================================================
function getBootstrap(p) {
  const year = String(p.year || thaiYear());
  const term = String(p.term || '1');
  const getSs = lazySpreadsheet_();
  const roster = readRoster(getSs);
  const riders = readRiders(getSs);
  const paid = readFarePaid(getSs, year, term);
  const cfg = getConfig();
  const summary = buildGradeSummaryData_(p, year, term, roster, riders, paid);
  const dashboard = buildDashboardData_(p, year, term, roster, riders, paid);
  return { ok: true, config: cfg, summary: summary, dashboard: dashboard };
}

// ============================================================
// KEEP WARM — เรียกจาก time-based trigger ทุก 5 นาที (เฉพาะ 07:00-18:00)
// เติม CacheService ล่วงหน้าเพื่อให้ getBootstrap/getFareGrid ตอบไวโดยไม่ต้องเปิด Sheet
// ============================================================
function keepWarm() {
  const now = new Date();
  const h = now.getHours();
  if (h < 7 || h > 18) return;
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const year = String(thaiYear());
  const m = now.getMonth() + 1;
  const term = (m >= 11 || m <= 2) ? '2' : '1';
  readRoster(ss, true);
  readRiders(ss, true);
  readFarePaid(ss, year, term, true);
}

// ============================================================
// UTILS
// ============================================================
function withMutationLock_(callback) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, error: 'ระบบกำลังบันทึกรายการอื่น กรุณาลองใหม่' };
  try { return callback(); }
  finally { lock.releaseLock(); }
}

// Fingerprint เฉพาะข้อมูลจาก caller; context ภายในอาจเปลี่ยนเมื่อ retry หลัง refresh session
function requestFingerprint_(p) {
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
      const result = Object.create(null);
      Object.keys(value).sort().forEach(function(key) { result[key] = canonical(value[key]); });
      return result;
    }
    return value;
  }
  const payload = {};
  Object.keys(p || {}).filter(function(key) {
    return key.charAt(0) !== '_' && key !== 'action' && key !== 'password';
  }).sort().forEach(function(key) { payload[key] = p[key]; });
  return base64Url_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify(canonical(payload)), Utilities.Charset.UTF_8));
}

function findIdempotentResult_(p, action) {
  const requestId = String(p._requestId || '');
  if (!requestId) return null;
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SH_AUDIT);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][1]) === requestId && String(rows[i][4]) === action && String(rows[i][2]) === String(p._actorId || '')) {
      try {
        const receiptDetail = JSON.parse(String(rows[i][6] || ''));
        if (!receiptDetail || receiptDetail._requestFingerprint !== requestFingerprint_(p)) {
          return { ok: false, error: 'request_id ถูกใช้กับข้อมูลอื่น หรือรายการเดิมไม่มีข้อมูลยืนยันคำขอ' };
        }
        const previous = JSON.parse(String(rows[i][7] || '{}'));
        if (!previous || typeof previous.ok !== 'boolean') throw new Error('invalid receipt');
        previous.idempotentReplay = true;
        return previous;
      } catch (e) { return { ok: false, error: 'อ่านผลรายการเดิมไม่ได้ กรุณาติดต่อผู้ดูแล' }; }
    }
  }
  return null;
}

function appendAudit_(p, action, target, detail, outcome) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName(SH_AUDIT);
  if (!sheet) { initSheetsUnlocked_(); sheet = ss.getSheetByName(SH_AUDIT); }
  sheet.appendRow([
    new Date(), String(p._requestId || ''), String(p._actorId || ''), String(p._actorName || ''),
    action, String(target || ''), JSON.stringify({ _requestFingerprint: requestFingerprint_(p), data: detail || {} }), JSON.stringify(outcome || {})
  ]);
  SpreadsheetApp.flush();
}

function thaiDate(d) {
  const y = d.getFullYear() + 543;
  const hh = String(d.getHours()).padStart(2,'0');
  const mm = String(d.getMinutes()).padStart(2,'0');
  return d.getDate() + ' ' + THAI_MONTHS[d.getMonth()] + ' ' + y + ' ' + hh + ':' + mm;
}
// ปีการศึกษาไทย: พ.ค.–ธ.ค. ใช้ พ.ศ. ปัจจุบัน, ม.ค.–เม.ย. ยังเป็นเทอม 2 ของปีการศึกษาก่อนหน้า
function thaiYear() {
  const d = new Date();
  const m = d.getMonth() + 1;
  return d.getFullYear() + 543 - (m <= 4 ? 1 : 0);
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🚌 ระบบค่ารถ')
    .addItem('⚙️ สร้าง/ตรวจชีตค่ารถ', 'initSheets')
    .addToUi();
}
