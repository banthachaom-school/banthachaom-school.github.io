(function (global) {
  'use strict';

  var THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

  // Legacy TH Sarabun / Windows-Thai Private Use Area glyph mappings seen in Thai PDFs
  var PUA_THAI_MAP = {
    '\uF700': '\u0E10', // ฐ (base)
    '\uF701': '\u0E34', // ิ
    '\uF702': '\u0E35', // ี
    '\uF703': '\u0E36', // ึ
    '\uF704': '\u0E37', // ื
    '\uF705': '\u0E48', // ่
    '\uF706': '\u0E49', // ้
    '\uF707': '\u0E4A', // ๊
    '\uF708': '\u0E4B', // ๋
    '\uF709': '\u0E4C', // ์
    '\uF70A': '\u0E48', // ่
    '\uF70B': '\u0E49', // ้
    '\uF70C': '\u0E4A', // ๊
    '\uF70D': '\u0E4B', // ๋
    '\uF70E': '\u0E4C', // ์
    '\uF70F': '\u0E0D', // ญ (tail-less)
    '\uF710': '\u0E31', // ั
    '\uF711': '\u0E47', // ็
    '\uF712': '\u0E47', // ็
    '\uF713': '\u0E48', // ่
    '\uF714': '\u0E49', // ้
    '\uF715': '\u0E4A', // ๊
    '\uF716': '\u0E4B', // ๋
    '\uF717': '\u0E4C', // ์
    '\uF718': '\u0E38', // ุ
    '\uF719': '\u0E39', // ู
    '\uF71A': '\u0E3A'  // ฺ
  };

  var THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
    'ม\\.ค\\.', 'ก\\.พ\\.', 'มี\\.ค\\.', 'เม\\.ย\\.', 'พ\\.ค\\.', 'มิ\\.ย\\.',
    'ก\\.ค\\.', 'ส\\.ค\\.', 'ก\\.ย\\.', 'ต\\.ค\\.', 'พ\\.ย\\.', 'ธ\\.ค\\.'
  ];

  var URGENCY_META = Object.freeze({
    normal:      { key: 'normal',      label: 'ปกติ',          badge: 'ปกติ',        prefix: '',              rank: 0 },
    urgent:      { key: 'urgent',      label: '⚡ ด่วน',       badge: '⚡ ด่วน',      prefix: '⚡ [ด่วน]',      rank: 1 },
    very_urgent: { key: 'very_urgent', label: '🔥 ด่วนมาก',    badge: '🔥 ด่วนมาก',   prefix: '🔥 [ด่วนมาก]',   rank: 2 },
    most_urgent: { key: 'most_urgent', label: '🚨 ด่วนที่สุด', badge: '🚨 ด่วนที่สุด', prefix: '🚨 [ด่วนที่สุด]', rank: 3 }
  });

  function thaiDigitsToArabic(str) {
    return String(str == null ? '' : str).replace(/[๐-๙]/g, function (ch) {
      var idx = THAI_DIGITS.indexOf(ch);
      return idx >= 0 ? String(idx) : ch;
    });
  }

  function mapPuaGlyphs(str) {
    return String(str == null ? '' : str).replace(/[\uF700-\uF71A]/g, function (ch) {
      return PUA_THAI_MAP[ch] || '';
    });
  }

  function normalizeThaiPdfText(raw) {
    var s = mapPuaGlyphs(raw || '');
    s = s.replace(/\r\n?/g, '\n');
    // Remove zero-width & soft hyphens
    s = s.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '');
    // Collapse horizontal spaces inside lines without erasing newlines
    s = s.replace(/[ \t\f\v]+/g, ' ');
    // Reattach Thai combining marks (vowels/tones) separated by spurious spaces in PDF extraction
    s = s.replace(/\s+([\u0E31\u0E33-\u0E3A\u0E47-\u0E4E])/g, '$1');
    // Fix common split official-document keywords (e.g. "เรื่ อง", "ด่ วน", "ส่ วนราชการ")
    s = s.replace(/เรื่\s+อง/g, 'เรื่อง');
    s = s.replace(/ด่\s+วน\s*ที่\s*สุด/g, 'ด่วนที่สุด');
    s = s.replace(/ด่\s+วน\s*มาก/g, 'ด่วนมาก');
    s = s.replace(/ด่\s+วน/g, 'ด่วน');
    s = s.replace(/ส่\s+วน\s*ราช\s*การ/g, 'ส่วนราชการ');
    s = s.replace(/วั\s+น\s*ที่/g, 'วันที่');
    // Fix spaced digits / Thai numbers inside reference codes e.g. "ศธ ๐๔๐๐๒/ ว ๑๒๓"
    s = s.replace(/\s+\/\s*/g, '/').replace(/\/\s+/g, '/');
    return s;
  }

  function cleanSingleLine(str, maxLen) {
    var s = String(str || '').replace(/\s+/g, ' ').trim();
    if (maxLen && s.length > maxLen) s = s.slice(0, maxLen).trim();
    return s;
  }

  function detectUrgency(normalizedText) {
    var head = normalizedText.slice(0, 1200);
    if (/ด่วนที่สุด/.test(head)) return 'most_urgent';
    if (/ด่วนมาก/.test(head)) return 'very_urgent';
    // Match standalone "ด่วน" (avoid matching words like "ส่วนราชการ" or "ด่วน" inside compound non-urgency words if preceded by ส่วน)
    if (/(?:^|[\s\n(【\[*])ด่วน(?=$|[\s\n)\].,:：*])/m.test(head)) return 'urgent';
    return 'normal';
  }

  function extractDocNo(normalizedText) {
    var arabic = thaiDigitsToArabic(normalizedText);
    var reList = [
      /(?:^|[\s\n])ที่\s*[:：]?\s*([ก-ฮ]{1,6}(?:\s*[0-9]{1,6}(?:\.[0-9]+)*)+(?:\s*\/\s*(?:ว\s*)?[0-9]{1,8}(?:\.[0-9]+)*)?)/m,
      /(?:^|[\s\n])ที่\s*[:：]?\s*([ก-ฮ0-9]{1,8}\s*\/\s*(?:ว\s*)?[0-9]{1,8})/m
    ];
    for (var i = 0; i < reList.length; i++) {
      var m = arabic.match(reList[i]);
      if (m && m[1]) {
        var val = cleanSingleLine(m[1], 60);
        // Strip trailing Thai words accidentally captured after numbers
        val = val.replace(/\s+(?:วันที่|ลงวันที่|เรื่อง|ส่วนราชการ).*$/, '').trim();
        if (val && /\d/.test(val)) return val;
      }
    }
    return '';
  }

  function extractDocDate(normalizedText) {
    var arabic = thaiDigitsToArabic(normalizedText);
    var monthAlt = '(?:' + THAI_MONTHS.join('|') + ')';
    var re = new RegExp('(?:ลงวันที่|วันที่)?\\s*([0-9]{1,2}\\s+' + monthAlt + '\\s*(?:พ\\.ศ\\.\\s*)?[0-9]{2,4})');
    var m = arabic.match(re);
    if (m && m[1]) {
      return cleanSingleLine(m[1].replace(/พ\.ศ\.\s*/g, ''), 40);
    }
    return '';
  }

  function extractFromOrg(normalizedText) {
    var lines = normalizedText.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    for (var i = 0; i < Math.min(lines.length, 25); i++) {
      var line = lines[i];
      var m = line.match(/^(?:ส่วนราชการ|จาก)\s*[:：]?\s*(.+)$/);
      if (m && m[1]) {
        var org = m[1]
          .replace(/\s+(?:โทร(?:ศัพท์|สาร)?|ที่\s+[ก-ฮ0-9]|วันที่|ลงวันที่).*$/, '')
          .trim();
        if (org.length >= 2) return cleanSingleLine(org, 100);
      }
    }
    // Check inline "จาก ..." after a space in flattened PDFs
    var inline = normalizedText.match(/(?:ส่วนราชการ|จาก)\s*[:：]\s*([^\n\r]{3,90})/);
    if (inline && inline[1]) {
      return cleanSingleLine(inline[1].replace(/\s+(?:โทร|ที่\s+[ก-ฮ0-9]|เรื่อง).*$/, ''), 100);
    }
    return '';
  }

  function extractTitle(normalizedText) {
    var lines = normalizedText.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/(?:^|\s)เรื่อง\s*[:：]?\s*(.+)$/);
      if (m && m[1]) {
        var candidate = m[1].trim();
        // If title wraps onto the very next line (before "เรียน" / "อ้างถึง" / "สิ่งที่ส่งมาด้วย")
        if (i + 1 < lines.length) {
          var nextLine = lines[i + 1];
          if (!/^(?:เรียน|อ้างถึง|สิ่งที่ส่งมาด้วย|ด้วย|ตามที่|จึงเรียนมา|ลงวันที่|วันที่|ที่\s)/i.test(nextLine) &&
              candidate.length < 110 && nextLine.length <= 90) {
            candidate = candidate + ' ' + nextLine;
          }
        }
        candidate = candidate.replace(/\s+(?:เรียน\s|อ้างถึง\s|สิ่งที่ส่งมาด้วย\s).*$/, '').trim();
        if (candidate.length >= 3) return cleanSingleLine(candidate, 160);
      }
    }
    return '';
  }

  function parseThaiOfficialDoc(rawText, fallbackFileName) {
    var norm = normalizeThaiPdfText(rawText || '');
    var urgency = detectUrgency(norm);
    var docNo = extractDocNo(norm);
    var docDate = extractDocDate(norm);
    var fromOrg = extractFromOrg(norm);
    var title = extractTitle(norm);
    var titleMatched = Boolean(title);
    if (!title && fallbackFileName) {
      title = String(fallbackFileName).replace(/\.[^.]+$/, '').trim();
    }
    var extractedFields = 0;
    if (titleMatched) extractedFields++;
    if (docNo) extractedFields++;
    if (docDate) extractedFields++;
    if (fromOrg) extractedFields++;
    if (urgency !== 'normal') extractedFields++;

    return {
      title: title,
      titleMatched: titleMatched,
      docNo: docNo,
      docDate: docDate,
      fromOrg: fromOrg,
      urgency: urgency,
      extractedFields: extractedFields
    };
  }

  function formatThaiDateShort(isoDate) {
    var s = String(isoDate || '').trim();
    if (!s) return '';
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return s;
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var year = Number(m[1]);
    var beYear = year < 2400 ? year + 543 : year;
    var mon = months[Math.max(0, Math.min(11, Number(m[2]) - 1))];
    return Number(m[3]) + ' ' + mon + ' ' + beYear;
  }

  function todayIsoLocal(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function getUrgencyMeta(urgency) {
    return URGENCY_META[urgency] || URGENCY_META.normal;
  }

  function formatTeacherListText(teachers, mentionAll) {
    if (mentionAll) return 'ทุกคนในโรงเรียน (@All)';
    var list = Array.isArray(teachers) ? teachers.filter(Boolean) : [];
    if (!list.length) return '-';
    if (list.length === 1) return list[0];
    return list.join(', ');
  }

  /**
   * Composes a concise single-string note for the existing GAS backend
   * so daily summary DM includes urgency, ref no, source org, and due date
   * without changing Code.gs schema.
   */
  function composeGasNote(entry) {
    if (!entry) return '';
    var parts = [];
    var urg = getUrgencyMeta(entry.urgency);
    if (urg.key !== 'normal') parts.push(urg.badge);
    if (entry.docNo) parts.push('ที่ ' + cleanSingleLine(entry.docNo, 60));
    if (entry.fromOrg) parts.push('จาก ' + cleanSingleLine(entry.fromOrg, 80));
    if (entry.dueDate) parts.push('กำหนดส่ง ' + formatThaiDateShort(entry.dueDate));
    var userNote = String(entry.note || '').trim();
    if (parts.length && userNote) return '[' + parts.join(' · ') + '] ' + userNote;
    if (parts.length) return '[' + parts.join(' · ') + ']';
    return userNote;
  }

  /**
   * Builds a crisp LINE Group message (0 LINE OA credits — teacher copies & pastes or shares).
   */
  function buildLineShareMessage(entry) {
    if (!entry) return '';
    var urg = getUrgencyMeta(entry.urgency);
    var headParts = [];
    if (urg.prefix) headParts.push(urg.prefix);
    headParts.push('แจ้งหนังสือเข้า / มอบหมายงาน');
    if (entry.recvNo) headParts.push('(รับที่ ' + entry.recvNo + ')');

    var lines = [headParts.join(' ')];
    lines.push('📄 เรื่อง: ' + (entry.title || '-'));

    var metaParts = [];
    if (entry.fromOrg) metaParts.push('จาก: ' + entry.fromOrg);
    if (entry.docNo) metaParts.push('ที่ ' + entry.docNo);
    if (entry.docDate) metaParts.push('ลว. ' + entry.docDate);
    if (metaParts.length) lines.push('🏛️ ' + metaParts.join(' · '));

    lines.push('👤 มอบหมาย: ' + formatTeacherListText(entry.teachers, entry.mentionAll));
    if (entry.dueDate) {
      lines.push('⏰ กำหนดดำเนินการ: ภายใน ' + formatThaiDateShort(entry.dueDate));
    }
    if (entry.note && String(entry.note).trim()) {
      lines.push('📝 การปฏิบัติ: ' + String(entry.note).trim());
    }
    if (entry.driveUrl) {
      lines.push('🔗 เปิดเอกสาร: ' + entry.driveUrl);
    }
    return lines.join('\n');
  }

  function nextReceiveNo(records, year) {
    var yr = String(year || (new Date().getFullYear() + 543));
    var maxSeq = 0;
    (Array.isArray(records) ? records : []).forEach(function (r) {
      if (!r || !r.recvNo) return;
      var m = String(r.recvNo).match(/^(\d+)\s*\/\s*(\d+)$/);
      if (m && m[2] === yr) {
        var n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxSeq) maxSeq = n;
      } else if (String(r.year || '') === yr) {
        var m2 = String(r.recvNo).match(/^(\d+)/);
        if (m2) {
          var n2 = parseInt(m2[1], 10);
          if (!isNaN(n2) && n2 > maxSeq) maxSeq = n2;
        }
      }
    });
    return String(maxSeq + 1).padStart(3, '0') + '/' + yr;
  }

  function upsertRegistryRecord(records, newRec) {
    var list = Array.isArray(records) ? records.slice() : [];
    if (!newRec || !newRec.title) return list;
    var recId = String(newRec.id || '');
    var url = String(newRec.driveUrl || '').trim();
    var existingIdx = -1;
    for (var i = 0; i < list.length; i++) {
      var cur = list[i];
      if (!cur) continue;
      if ((recId && String(cur.id) === recId) || (url && String(cur.driveUrl || '').trim() === url)) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      var merged = Object.assign({}, list[existingIdx], newRec);
      list.splice(existingIdx, 1);
      list.unshift(merged);
      return list;
    }
    list.unshift(newRec);
    return list;
  }

  function filterRegistryRecords(records, filters) {
    var f = filters || {};
    var year = f.year && f.year !== 'all' ? String(f.year) : '';
    var teacher = f.teacher && f.teacher !== 'all' ? String(f.teacher) : '';
    var status = f.status && f.status !== 'all' ? String(f.status) : '';
    var urgency = f.urgency && f.urgency !== 'all' ? String(f.urgency) : '';
    var q = String(f.q || '').trim().toLowerCase();

    return (Array.isArray(records) ? records : []).filter(function (r) {
      if (!r) return false;
      if (year && String(r.year || '') !== year) return false;
      if (status && (r.status || 'pending') !== status) return false;
      if (urgency && (r.urgency || 'normal') !== urgency) return false;
      if (teacher) {
        var list = Array.isArray(r.teachers) ? r.teachers : [];
        if (!r.mentionAll && list.indexOf(teacher) < 0) return false;
      }
      if (q) {
        var hay = [
          r.recvNo, r.docNo, r.title, r.fromOrg, r.note, r.docDate,
          Array.isArray(r.teachers) ? r.teachers.join(' ') : ''
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function csvCell(val) {
    var s = String(val == null ? '' : val).replace(/\r\n?/g, ' ');
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function recordsToCsv(records) {
    var headers = [
      'เลขทะเบียนรับ', 'วันที่รับ', 'เลขที่หนังสือ', 'ลงวันที่ในหนังสือ', 'จากหน่วยงาน',
      'เรื่อง', 'ชั้นความเร็ว', 'ผู้รับผิดชอบ', 'กำหนดส่ง', 'สถานะ', 'หมายเหตุ', 'ลิงก์เอกสาร'
    ];
    var rows = [headers.map(csvCell).join(',')];
    (Array.isArray(records) ? records : []).forEach(function (r) {
      if (!r) return;
      var statusTxt = (r.status === 'done') ? 'ดำเนินการแล้ว' : 'รอดำเนินการ';
      var urgTxt = getUrgencyMeta(r.urgency).label.replace(/^[^\u0E00-\u0E7F]+/, '').trim() || 'ปกติ';
      rows.push([
        r.recvNo || '',
        formatThaiDateShort(r.recvDate),
        r.docNo || '',
        r.docDate || '',
        r.fromOrg || '',
        r.title || '',
        urgTxt,
        formatTeacherListText(r.teachers, r.mentionAll),
        r.dueDate ? formatThaiDateShort(r.dueDate) : '',
        statusTxt,
        r.note || '',
        r.driveUrl || ''
      ].map(csvCell).join(','));
    });
    return '\uFEFF' + rows.join('\n');
  }

  var api = {
    URGENCY_META: URGENCY_META,
    thaiDigitsToArabic: thaiDigitsToArabic,
    normalizeThaiPdfText: normalizeThaiPdfText,
    parseThaiOfficialDoc: parseThaiOfficialDoc,
    formatThaiDateShort: formatThaiDateShort,
    todayIsoLocal: todayIsoLocal,
    getUrgencyMeta: getUrgencyMeta,
    formatTeacherListText: formatTeacherListText,
    composeGasNote: composeGasNote,
    buildLineShareMessage: buildLineShareMessage,
    nextReceiveNo: nextReceiveNo,
    upsertRegistryRecord: upsertRegistryRecord,
    filterRegistryRecords: filterRegistryRecords,
    recordsToCsv: recordsToCsv
  };

  global.SarabunUtils = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
