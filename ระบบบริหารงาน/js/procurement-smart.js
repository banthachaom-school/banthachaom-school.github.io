(function (global) {
  'use strict';

  var META_PREFIX = 'PROC_META_V1:';
  var LAST_COMMITTEE_KEY = 'budget.last.committees.v1';

  var TOR_OBJECTIVE_PRESETS = Object.freeze([
    'ใช้ในการจัดการเรียนการสอนและพัฒนาผู้เรียน',
    'ใช้ในการบริหารจัดการสำนักงานและงานธุรการ',
    'ปรับปรุงซ่อมแซมอาคารสถานที่และครุภัณฑ์ให้พร้อมใช้งาน',
    'จัดกิจกรรมพัฒนาผู้เรียนตามโครงการ',
    'จัดหาวัสดุอุปกรณ์เพื่อสนับสนุนการดำเนินงาน',
    'บำรุงรักษาระบบไฟฟ้า ประปา และสาธารณูปโภค'
  ]);

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function defaultProcMeta() {
    return {
      docMode: null,
      vatMode: 'inclusive',
      validityDays: 1,
      receiptBook: '',
      receiptNo: '',
      withdrawerId: ''
    };
  }

  function encodeProcMeta(meta) {
    var m = Object.assign(defaultProcMeta(), meta || {});
    var clean = {
      docMode: m.docMode === 'short' ? 'short' : (m.docMode === 'full' ? 'full' : null),
      vatMode: m.vatMode === 'exclusive' ? 'exclusive' : 'inclusive',
      validityDays: Math.max(1, parseInt(m.validityDays, 10) || 1),
      receiptBook: String(m.receiptBook || '').trim().slice(0, 40),
      receiptNo: String(m.receiptNo || '').trim().slice(0, 60),
      withdrawerId: String(m.withdrawerId || '').trim().slice(0, 80)
    };
    return META_PREFIX + JSON.stringify(clean);
  }

  function decodeProcMeta(raw) {
    var def = defaultProcMeta();
    var s = String(raw || '').trim();
    if (!s || s.indexOf(META_PREFIX) !== 0) return def;
    try {
      var parsed = JSON.parse(s.slice(META_PREFIX.length));
      if (!parsed || typeof parsed !== 'object') return def;
      return {
        docMode: parsed.docMode === 'short' ? 'short' : (parsed.docMode === 'full' ? 'full' : null),
        vatMode: parsed.vatMode === 'exclusive' ? 'exclusive' : 'inclusive',
        validityDays: Math.max(1, parseInt(parsed.validityDays, 10) || 1),
        receiptBook: String(parsed.receiptBook || '').trim(),
        receiptNo: String(parsed.receiptNo || '').trim(),
        withdrawerId: String(parsed.withdrawerId || '').trim()
      };
    } catch (e) {
      return def;
    }
  }

  function inferDefaultDocMode(amount) {
    var n = Number(amount);
    if (!isFinite(n) || n <= 0) return 'full';
    return n <= 5000 ? 'short' : 'full';
  }

  /**
   * Computes VAT & grand total without double-taxing retail receipts.
   * - inclusive: item prices already include 7% VAT -> base = total / 1.07, vat = total - base, grand = total
   * - exclusive: item prices exclude 7% VAT -> base = total, vat = total * 0.07, grand = base + vat
   */
  function calcProcTotals(subTotal, vatApplicable, vatMode) {
    var raw = round2(Math.max(0, Number(subTotal) || 0));
    if (!vatApplicable) {
      return { baseAmount: raw, vatAmount: 0, grandTotal: raw };
    }
    if (vatMode === 'exclusive') {
      var vatEx = round2(raw * 0.07);
      return { baseAmount: raw, vatAmount: vatEx, grandTotal: round2(raw + vatEx) };
    }
    // default: inclusive (Thai retail receipts / tax invoices)
    var baseIn = round2(raw / 1.07);
    var vatIn = round2(raw - baseIn);
    return { baseAmount: baseIn, vatAmount: vatIn, grandTotal: raw };
  }

  function formatIsoDateLocal(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  /**
   * Adds business days (Mon-Fri) to an ISO date string (YYYY-MM-DD).
   * If offsetDays === 0 and start falls on Sat/Sun, snaps forward to Monday.
   */
  function addThaiBusinessDays(isoDate, offsetDays) {
    var m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    var d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
    // Snap starting weekend to Monday
    while (d.getDay() === 0 || d.getDay() === 6) {
      d.setDate(d.getDate() + 1);
    }
    var steps = Math.max(0, parseInt(offsetDays, 10) || 0);
    while (steps > 0) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) steps--;
    }
    return formatIsoDateLocal(d);
  }

  function generateProcurementDateSchedule(startIso, docMode) {
    var d0 = addThaiBusinessDays(startIso, 0);
    var d1 = addThaiBusinessDays(d0, 1);
    var d2 = addThaiBusinessDays(d0, 2);
    if (docMode === 'short') {
      return {
        date_request: d0,
        date_approve_tor: '',
        date_order_tor: '',
        date_agree_tor: '',
        date_request_buy: d0,
        date_announce: d0,
        date_order: d0,
        date_due: d1,
        date_deliver: d1,
        date_withdraw: d1
      };
    }
    return {
      date_request: d0,
      date_approve_tor: d0,
      date_order_tor: d0,
      date_agree_tor: d0,
      date_request_buy: d1,
      date_announce: d1,
      date_order: d1,
      date_due: d2,
      date_deliver: d2,
      date_withdraw: d2
    };
  }

  function getPresetDocIndices(docMode) {
    if (docMode === 'short') {
      return [1, 2, 8, 9, 17, 18, 10, 11, 12, 13, 14, 19, 15, 16];
    }
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 17, 18, 10, 11, 12, 13, 14, 19, 15, 20, 16];
  }

  var api = {
    META_PREFIX: META_PREFIX,
    LAST_COMMITTEE_KEY: LAST_COMMITTEE_KEY,
    TOR_OBJECTIVE_PRESETS: TOR_OBJECTIVE_PRESETS,
    defaultProcMeta: defaultProcMeta,
    encodeProcMeta: encodeProcMeta,
    decodeProcMeta: decodeProcMeta,
    inferDefaultDocMode: inferDefaultDocMode,
    calcProcTotals: calcProcTotals,
    addThaiBusinessDays: addThaiBusinessDays,
    generateProcurementDateSchedule: generateProcurementDateSchedule,
    getPresetDocIndices: getPresetDocIndices
  };

  global.ProcurementSmart = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
