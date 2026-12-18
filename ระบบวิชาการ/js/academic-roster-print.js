/* ============================================================================
   Academic Printable Class Roster Builder (A4 Official Thai School Format)
   Strict CSP-safe (no inline handlers). Pulls live from AcademicAppBridge.
   ============================================================================ */
(function (global) {
  'use strict';

  var THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
  var ROOM_ORDER = ['อ.1', 'อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toThaiDigits(val) {
    return String(val == null ? '' : val).replace(/[0-9]/g, function (d) {
      return THAI_DIGITS[Number(d)];
    });
  }

  function fmtNum(val, useThaiDigits) {
    var s = String(val == null ? '' : val);
    return useThaiDigits ? toThaiDigits(s) : s;
  }

  function formatThaiClassroomOfficial(room, useThaiDigits) {
    var r = String(room || '').trim();
    if (!r) return 'ไม่ระบุชั้นเรียน';
    var mKg = r.match(/^อ\.?\s*(\d+)(.*)$/);
    if (mKg) return fmtNum('ชั้นอนุบาลปีที่ ' + mKg[1] + (mKg[2] || ''), useThaiDigits);
    var mPr = r.match(/^ป\.?\s*(\d+)(.*)$/);
    if (mPr) return fmtNum('ชั้นประถมศึกษาปีที่ ' + mPr[1] + (mPr[2] || ''), useThaiDigits);
    var mSc = r.match(/^ม\.?\s*(\d+)(.*)$/);
    if (mSc) return fmtNum('ชั้นมัธยมศึกษาปีที่ ' + mSc[1] + (mSc[2] || ''), useThaiDigits);
    return fmtNum('ชั้น ' + r, useThaiDigits);
  }

  function roomSortKey(room) {
    var r = String(room || '').trim();
    var idx = ROOM_ORDER.indexOf(r);
    if (idx !== -1) return idx;
    var base = r.replace(/\/.*$/, '');
    var baseIdx = ROOM_ORDER.indexOf(base);
    if (baseIdx !== -1) return baseIdx + 0.5;
    return 999;
  }

  function countGender(students) {
    var male = 0, female = 0, other = 0;
    (students || []).forEach(function (s) {
      var p = String((s && s.prefix) || '').trim();
      if (/^(ด\.?\s*ช\.?|เด็กชาย|นาย)$/.test(p)) male++;
      else if (/^(ด\.?\s*ญ\.?|เด็กหญิง|นางสาว|น\.?\s*ส\.?|นาง)$/.test(p)) female++;
      else other++;
    });
    return { total: (students || []).length, male: male, female: female, other: other };
  }

  function groupAndSortRoster(students, opts) {
    var o = opts || {};
    var yr = o.academicYear ? String(o.academicYear) : '';
    var includeInactive = Boolean(o.includeInactive);
    var targetRoom = o.classroom ? String(o.classroom).trim() : 'ALL';

    var filtered = (Array.isArray(students) ? students : []).filter(function (s) {
      if (!s) return false;
      if (yr && s.academic_year && String(s.academic_year) !== yr) return false;
      if (!includeInactive && s.status && s.status !== 'active') return false;
      var rm = String(s.classroom || '').trim();
      if (targetRoom && targetRoom !== 'ALL' && rm !== targetRoom) return false;
      return true;
    });

    var byRoom = {};
    filtered.forEach(function (s) {
      var rm = String(s.classroom || 'ไม่ระบุห้อง').trim() || 'ไม่ระบุห้อง';
      if (!byRoom[rm]) byRoom[rm] = [];
      byRoom[rm].push(s);
    });

    var rooms = Object.keys(byRoom).sort(function (a, b) {
      var ka = roomSortKey(a), kb = roomSortKey(b);
      if (ka !== kb) return ka - kb;
      return a.localeCompare(b, 'th');
    });

    return rooms.map(function (rm) {
      var list = byRoom[rm].slice().sort(function (a, b) {
        var na = a.student_no != null && a.student_no !== '' ? Number(a.student_no) : 999999;
        var nb = b.student_no != null && b.student_no !== '' ? Number(b.student_no) : 999999;
        if (na !== nb) return na - nb;
        var ca = String(a.school_student_number || '');
        var cb = String(b.school_student_number || '');
        if (ca !== cb) return ca.localeCompare(cb, 'en', { numeric: true });
        return String(a.first_name || '').localeCompare(String(b.first_name || ''), 'th');
      });
      return { classroom: rm, students: list };
    });
  }

  var PRESETS = {
    attendance: {
      title: 'แบบบันทึกการเช็คชื่อนักเรียน',
      checkCount: 10,
      checkHeaderMode: 'blank',
      writeCols: [{ label: 'หมายเหตุ', width: 'md' }],
      orientation: 'portrait'
    },
    score: {
      title: 'แบบบันทึกคะแนนเก็บรายวิชา',
      checkCount: 8,
      checkHeaderMode: 'number',
      writeCols: [{ label: 'รวม', width: 'sm' }, { label: 'หมายเหตุ', width: 'sm' }],
      orientation: 'portrait'
    },
    signature: {
      title: 'แบบลงชื่อรับเอกสาร / รับเงินนักเรียน',
      checkCount: 0,
      checkHeaderMode: 'blank',
      writeCols: [
        { label: 'จำนวนเงิน (บาท)', width: 'sm' },
        { label: 'ลายมือชื่อผู้รับ', width: 'lg' },
        { label: 'หมายเหตุ', width: 'md' }
      ],
      orientation: 'portrait'
    },
    blank: {
      title: 'รายชื่อนักเรียนประจำชั้น',
      checkCount: 0,
      checkHeaderMode: 'blank',
      writeCols: [{ label: 'หมายเหตุ', width: 'lg' }],
      orientation: 'portrait'
    }
  };

  function getCheckColumnHeaders(count, mode, useThaiDigits) {
    var n = Math.max(0, Math.min(25, Number(count) || 0));
    var out = [];
    for (var i = 1; i <= n; i++) {
      out.push(mode === 'number' ? fmtNum(i, useThaiDigits) : '');
    }
    return out;
  }

  function buildRosterSheetHtml(room, students, opts) {
    var o = opts || {};
    var useThai = Boolean(o.useThaiDigits);
    var showNo = o.showNo !== false;
    var showCode = o.showCode !== false;
    var splitName = Boolean(o.splitName);
    var showLogo = o.showLogo !== false;
    var showSummary = o.showSummary !== false;
    var showSignature = o.showSignature !== false;
    var schoolName = String(o.schoolName || 'โรงเรียนบ้านท่าชะอม').trim();
    var docTitle = String(o.title || 'รายชื่อนักเรียนประจำชั้น').trim();
    var academicYear = String(o.academicYear || '2569').trim();
    var termText = String(o.term || '').trim();
    var teacherName = String(o.teacherName || '').trim();
    var checkHeaders = getCheckColumnHeaders(o.checkCount, o.checkHeaderMode, useThai);
    var writeCols = Array.isArray(o.writeCols) ? o.writeCols.filter(function (c) { return c && String(c.label || '').trim() !== ''; }) : [];
    var compact = (students || []).length > 28;
    var isLandscape = o.orientation === 'landscape';

    // Proportional % widths derived from exact mm weights so table fits 100% flush on both A4 print & responsive preview
    var colWeights = [];
    if (showNo) colWeights.push(10);
    if (showCode) colWeights.push(23);
    if (splitName) {
      colWeights.push(14);
      colWeights.push(isLandscape ? 30 : 25);
      colWeights.push(isLandscape ? 32 : 27);
    } else {
      colWeights.push(isLandscape ? 64 : 55);
    }
    var chkW = checkHeaders.length > 12 ? 6.2 : 7.5;
    checkHeaders.forEach(function () { colWeights.push(chkW); });
    writeCols.forEach(function (wc) {
      colWeights.push(wc.width === 'lg' ? 36 : (wc.width === 'sm' ? 18 : 26));
    });
    var totalW = colWeights.reduce(function (a, b) { return a + b; }, 0) || 100;
    var colDefs = colWeights.map(function (w) {
      return '<col style="width:' + ((w / totalW) * 100).toFixed(2) + '%">';
    });

    var thCells = [];
    if (showNo) thCells.push('<th class="rc-c rc-nowrap">ที่</th>');
    if (showCode) thCells.push('<th class="rc-c rc-nowrap">เลขประจำตัว</th>');
    if (splitName) {
      thCells.push('<th class="rc-c rc-nowrap">คำนำหน้า</th>');
      thCells.push('<th class="rc-c">ชื่อ</th>');
      thCells.push('<th class="rc-c">นามสกุล</th>');
    } else {
      thCells.push('<th class="rc-c">ชื่อ – สกุล</th>');
    }
    checkHeaders.forEach(function (lbl) {
      thCells.push('<th class="rc-c rc-chk">' + esc(lbl) + '</th>');
    });
    writeCols.forEach(function (wc) {
      thCells.push('<th class="rc-c">' + esc(fmtNum(wc.label, useThai)) + '</th>');
    });

    var trRows = (students || []).map(function (s, idx) {
      var noVal = (s.student_no != null && s.student_no !== '') ? s.student_no : (idx + 1);
      var codeVal = String(s.school_student_number || '').trim() || '—';
      var prefix = String(s.prefix || '').trim();
      var first = String(s.first_name || '').trim();
      var last = String(s.last_name || '').trim();
      var fullName = (prefix ? prefix : '') + first + (last ? ('  ' + last) : '');
      var tds = [];
      if (showNo) tds.push('<td class="rc-c rc-num">' + esc(fmtNum(noVal, useThai)) + '</td>');
      if (showCode) tds.push('<td class="rc-c rc-num">' + esc(fmtNum(codeVal, useThai)) + '</td>');
      if (splitName) {
        tds.push('<td class="rc-c">' + esc(prefix) + '</td>');
        tds.push('<td class="rc-l">' + esc(first) + '</td>');
        tds.push('<td class="rc-l">' + esc(last) + '</td>');
      } else {
        tds.push('<td class="rc-l">' + esc(fullName) + '</td>');
      }
      checkHeaders.forEach(function () { tds.push('<td class="rc-chk"></td>'); });
      writeCols.forEach(function () { tds.push('<td></td>'); });
      return '<tr>' + tds.join('') + '</tr>';
    });

    if (!trRows.length) {
      var totalCols = (showNo ? 1 : 0) + (showCode ? 1 : 0) + (splitName ? 3 : 1) + checkHeaders.length + writeCols.length;
      trRows.push('<tr><td colspan="' + totalCols + '" class="rc-c" style="padding:14px;color:#666">ไม่พบรายชื่อนักเรียนในชั้นนี้</td></tr>');
    }

    var gCount = countGender(students);
    var subParts = [formatThaiClassroomOfficial(room, useThai)];
    if (termText) subParts.push(fmtNum('ภาคเรียนที่ ' + termText, useThai));
    if (academicYear) subParts.push(fmtNum('ปีการศึกษา ' + academicYear, useThai));

    var summaryHtml = showSummary
      ? '<div class="roster-sum">รวมทั้งหมด <strong>' + esc(fmtNum(gCount.total, useThai)) + '</strong> คน ' +
        '(ชาย ' + esc(fmtNum(gCount.male, useThai)) + ' คน · หญิง ' + esc(fmtNum(gCount.female, useThai)) + ' คน' +
        (gCount.other > 0 ? (' · ไม่ระบุ ' + esc(fmtNum(gCount.other, useThai)) + ' คน') : '') + ')</div>'
      : '<div></div>';

    var sigName = teacherName ? ('( ' + esc(teacherName) + ' )') : '( .................................................. )';
    var sigHtml = showSignature
      ? '<div class="roster-sig">' +
          '<div>ลงชื่อ .................................................... ผู้บันทึก</div>' +
          '<div class="roster-sig-name">' + sigName + '</div>' +
          '<div class="roster-sig-role">ครูประจำ' + esc(formatThaiClassroomOfficial(room, useThai)) + '</div>' +
        '</div>'
      : '';

    return '<section class="roster-sheet' + (compact ? ' roster-compact' : '') + (isLandscape ? ' roster-landscape' : '') + '">' +
      '<header class="roster-hdr">' +
        (showLogo ? '<img class="roster-logo" src="../assets/school-logo.png?v=20261218-2" alt="โลโก้โรงเรียน">' : '') +
        '<div class="roster-school">' + esc(schoolName) + '</div>' +
        '<div class="roster-title">' + esc(fmtNum(docTitle, useThai)) + '</div>' +
        '<div class="roster-sub">' + esc(subParts.join('   ')) + '</div>' +
      '</header>' +
      '<table class="roster-tbl">' +
        '<colgroup>' + colDefs.join('') + '</colgroup>' +
        '<thead><tr>' + thCells.join('') + '</tr></thead>' +
        '<tbody>' + trRows.join('') + '</tbody>' +
      '</table>' +
      ((showSummary || showSignature) ? ('<footer class="roster-ftr">' + summaryHtml + sigHtml + '</footer>') : '') +
    '</section>';
  }

  function buildRosterCsv(groups, opts) {
    var o = opts || {};
    var useThai = Boolean(o.useThaiDigits);
    var showNo = o.showNo !== false;
    var showCode = o.showCode !== false;
    var splitName = Boolean(o.splitName);
    var checkHeaders = getCheckColumnHeaders(o.checkCount, o.checkHeaderMode, useThai);
    var writeCols = Array.isArray(o.writeCols) ? o.writeCols.filter(function (c) { return c && String(c.label || '').trim() !== ''; }) : [];

    var header = ['ชั้นเรียน'];
    if (showNo) header.push('ที่');
    if (showCode) header.push('เลขประจำตัว');
    if (splitName) header.push('คำนำหน้า', 'ชื่อ', 'นามสกุล');
    else header.push('ชื่อ-สกุล');
    checkHeaders.forEach(function (h, i) { header.push(h || ('ช่อง ' + (i + 1))); });
    writeCols.forEach(function (wc) { header.push(wc.label); });

    var lines = [header];
    (groups || []).forEach(function (grp) {
      (grp.students || []).forEach(function (s, idx) {
        var row = [grp.classroom];
        var noVal = (s.student_no != null && s.student_no !== '') ? s.student_no : (idx + 1);
        var codeVal = String(s.school_student_number || '').trim();
        var prefix = String(s.prefix || '').trim();
        var first = String(s.first_name || '').trim();
        var last = String(s.last_name || '').trim();
        if (showNo) row.push(fmtNum(noVal, useThai));
        if (showCode) row.push(fmtNum(codeVal, useThai));
        if (splitName) row.push(prefix, first, last);
        else row.push((prefix ? prefix : '') + first + (last ? (' ' + last) : ''));
        checkHeaders.forEach(function () { row.push(''); });
        writeCols.forEach(function () { row.push(''); });
        lines.push(row);
      });
    });

    return '\uFEFF' + lines.map(function (row) {
      return row.map(function (cell) {
        var str = String(cell == null ? '' : cell);
        return /[",\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
      }).join(',');
    }).join('\r\n');
  }

  // ---- Interactive Modal Controller ----
  var state = {
    classroom: 'ALL',
    title: PRESETS.attendance.title,
    term: '',
    orientation: 'portrait',
    useThaiDigits: false,
    showNo: true,
    showCode: true,
    splitName: false,
    showLogo: true,
    showSummary: true,
    showSignature: true,
    includeInactive: false,
    teacherName: '',
    checkCount: 10,
    checkHeaderMode: 'blank',
    writeCols: [{ label: 'หมายเหตุ', width: 'md' }]
  };

  function getSnapshotStudents() {
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    var yrSel = global.document && global.document.getElementById('reg-year');
    var yr = (yrSel && yrSel.value) || (snap && snap.academicYear) || '2569';
    return {
      students: (snap && Array.isArray(snap.students)) ? snap.students : [],
      academicYear: String(yr)
    };
  }

  function updatePageOrientationRule() {
    if (typeof global.document === 'undefined') return;
    var el = global.document.getElementById('roster-page-rule');
    if (!el) {
      el = global.document.createElement('style');
      el.id = 'roster-page-rule';
      global.document.head.appendChild(el);
    }
    var sz = state.orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';
    el.textContent = '@page { size: ' + sz + '; margin: 11mm 13mm; }';
  }

  function renderWriteColsEditor() {
    var box = global.document && global.document.getElementById('roster-write-cols');
    if (!box) return;
    if (!state.writeCols.length) {
      box.innerHTML = '<div style="font-size:12.5px;color:var(--lg-ink-muted);padding:4px 0">ยังไม่มีช่องเขียนต่อท้าย (กด + เพิ่มคอลัมน์ด้านล่าง)</div>';
      return;
    }
    box.innerHTML = state.writeCols.map(function (wc, idx) {
      return '<div class="roster-wc-row">' +
        '<input type="text" class="inp roster-wc-label" data-idx="' + idx + '" value="' + esc(wc.label) + '" placeholder="ชื่อหัวคอลัมน์ เช่น หมายเหตุ">' +
        '<select class="sel roster-wc-width" data-idx="' + idx + '" aria-label="ความกว้างคอลัมน์">' +
          '<option value="sm"' + (wc.width === 'sm' ? ' selected' : '') + '>แคบ</option>' +
          '<option value="md"' + (wc.width === 'md' ? ' selected' : '') + '>กลาง</option>' +
          '<option value="lg"' + (wc.width === 'lg' ? ' selected' : '') + '>กว้าง</option>' +
        '</select>' +
        '<button type="button" class="btn roster-wc-del" data-idx="' + idx + '" aria-label="ลบคอลัมน์" style="padding:6px 10px;min-height:36px">✕</button>' +
      '</div>';
    }).join('');

    box.querySelectorAll('.roster-wc-label').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var i = Number(inp.getAttribute('data-idx'));
        if (state.writeCols[i]) { state.writeCols[i].label = inp.value; renderPreview(); }
      });
    });
    box.querySelectorAll('.roster-wc-width').forEach(function (sel) {
      sel.addEventListener('change', function () {
        var i = Number(sel.getAttribute('data-idx'));
        if (state.writeCols[i]) { state.writeCols[i].width = sel.value; renderPreview(); }
      });
    });
    box.querySelectorAll('.roster-wc-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-idx'));
        state.writeCols.splice(i, 1);
        renderWriteColsEditor();
        renderPreview();
      });
    });
  }

  function renderPreview() {
    var preview = global.document && global.document.getElementById('roster-preview-pages');
    var printRoot = global.document && global.document.getElementById('roster-print-root');
    var hintEl = global.document && global.document.getElementById('roster-orient-hint');
    var countEl = global.document && global.document.getElementById('roster-page-count');
    if (!preview) return;

    var src = getSnapshotStudents();
    var groups = groupAndSortRoster(src.students, {
      academicYear: src.academicYear,
      classroom: state.classroom,
      includeInactive: state.includeInactive
    });

    if (hintEl) {
      hintEl.hidden = !(state.checkCount > 12 && state.orientation === 'portrait');
    }

    var opts = Object.assign({}, state, {
      academicYear: src.academicYear,
      teacherName: state.classroom === 'ALL' ? '' : state.teacherName
    });
    var html = groups.length
      ? groups.map(function (g) { return buildRosterSheetHtml(g.classroom, g.students, opts); }).join('')
      : '<div style="padding:32px;text-align:center;color:#555;background:#fff;border-radius:10px">ไม่พบรายชื่อนักเรียนในปีการศึกษา ' + esc(src.academicYear) + ' (นำเข้าข้อมูล Q-Info หรือกดโหลดข้อมูลตัวอย่างก่อน)</div>';

    preview.innerHTML = html;
    if (printRoot) printRoot.innerHTML = html;
    if (countEl) {
      var totalStu = groups.reduce(function (acc, g) { return acc + g.students.length; }, 0);
      countEl.textContent = groups.length + ' แผ่น A4 · ' + totalStu + ' คน (' + (state.orientation === 'landscape' ? 'แนวนอน' : 'แนวตั้ง') + ')';
    }
    updatePageOrientationRule();
  }

  function populateClassroomSelect() {
    var sel = global.document && global.document.getElementById('roster-room-sel');
    if (!sel) return;
    var src = getSnapshotStudents();
    var groups = groupAndSortRoster(src.students, {
      academicYear: src.academicYear,
      classroom: 'ALL',
      includeInactive: state.includeInactive
    });
    var optsHtml = '<option value="ALL">ทุกชั้นเรียน (แยกหน้าละ 1 ห้อง · ' + groups.length + ' ห้อง)</option>';
    groups.forEach(function (g) {
      optsHtml += '<option value="' + esc(g.classroom) + '">' + esc(g.classroom) + ' (' + g.students.length + ' คน)</option>';
    });
    sel.innerHTML = optsHtml;
    if (state.classroom !== 'ALL' && !groups.some(function (g) { return g.classroom === state.classroom; })) {
      state.classroom = groups.length ? groups[0].classroom : 'ALL';
    }
    sel.value = state.classroom;
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    state.title = p.title;
    state.checkCount = p.checkCount;
    state.checkHeaderMode = p.checkHeaderMode;
    state.writeCols = p.writeCols.map(function (c) { return { label: c.label, width: c.width }; });
    state.orientation = p.orientation;
    syncInputsFromState();
    renderWriteColsEditor();
    renderPreview();
  }

  function syncInputsFromState() {
    var doc = global.document;
    if (!doc) return;
    var setVal = function (id, v) { var e = doc.getElementById(id); if (e) e.value = v; };
    var setChk = function (id, v) { var e = doc.getElementById(id); if (e) e.checked = Boolean(v); };
    setVal('roster-title-inp', state.title);
    setVal('roster-term-inp', state.term);
    setVal('roster-orient-sel', state.orientation);
    setVal('roster-digits-sel', state.useThaiDigits ? 'thai' : 'arabic');
    setVal('roster-chk-count', String(state.checkCount));
    setVal('roster-chk-mode', state.checkHeaderMode);
    setVal('roster-teacher-inp', state.teacherName);
    setChk('roster-show-no', state.showNo);
    setChk('roster-show-code', state.showCode);
    setChk('roster-split-name', state.splitName);
    setChk('roster-show-logo', state.showLogo);
    setChk('roster-show-summary', state.showSummary);
    setChk('roster-show-sig', state.showSignature);
  }

  function openRosterModal() {
    var modal = global.document && global.document.getElementById('reg-roster-modal');
    if (!modal) return;
    populateClassroomSelect();
    syncInputsFromState();
    renderWriteColsEditor();
    renderPreview();
    modal.hidden = false;
  }

  function closeRosterModal() {
    var modal = global.document && global.document.getElementById('reg-roster-modal');
    if (modal) modal.hidden = true;
  }

  function exportRosterCsv() {
    var src = getSnapshotStudents();
    var groups = groupAndSortRoster(src.students, {
      academicYear: src.academicYear,
      classroom: state.classroom,
      includeInactive: state.includeInactive
    });
    var csv = buildRosterCsv(groups, Object.assign({}, state, { academicYear: src.academicYear }));
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = global.document.createElement('a');
    a.href = url;
    var roomSlug = state.classroom === 'ALL' ? 'all-classes' : state.classroom;
    a.download = 'roster-' + src.academicYear + '-' + roomSlug + '.csv';
    global.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function wire() {
    var doc = global.document;
    if (!doc) return;
    var openBtn = doc.getElementById('btn-open-roster-print');
    if (openBtn) openBtn.addEventListener('click', openRosterModal);

    var modal = doc.getElementById('reg-roster-modal');
    if (!modal) return;
    modal.addEventListener('click', function (e) { if (e.target === modal) closeRosterModal(); });
    doc.querySelectorAll('[data-roster-close]').forEach(function (b) { b.addEventListener('click', closeRosterModal); });
    doc.querySelectorAll('[data-roster-preset]').forEach(function (b) {
      b.addEventListener('click', function () { applyPreset(b.getAttribute('data-roster-preset')); });
    });

    var on = function (id, ev, fn) { var e = doc.getElementById(id); if (e) e.addEventListener(ev, fn); };
    on('roster-room-sel', 'change', function (e) { state.classroom = e.target.value; renderPreview(); });
    on('roster-title-inp', 'input', function (e) { state.title = e.target.value; renderPreview(); });
    on('roster-term-inp', 'input', function (e) { state.term = e.target.value; renderPreview(); });
    on('roster-orient-sel', 'change', function (e) { state.orientation = e.target.value; renderPreview(); });
    on('roster-digits-sel', 'change', function (e) { state.useThaiDigits = e.target.value === 'thai'; renderPreview(); });
    on('roster-chk-count', 'input', function (e) {
      state.checkCount = Math.max(0, Math.min(25, Number(e.target.value) || 0));
      renderPreview();
    });
    on('roster-chk-mode', 'change', function (e) { state.checkHeaderMode = e.target.value; renderPreview(); });
    on('roster-teacher-inp', 'input', function (e) { state.teacherName = e.target.value; renderPreview(); });
    on('roster-show-no', 'change', function (e) { state.showNo = e.target.checked; renderPreview(); });
    on('roster-show-code', 'change', function (e) { state.showCode = e.target.checked; renderPreview(); });
    on('roster-split-name', 'change', function (e) { state.splitName = e.target.checked; renderPreview(); });
    on('roster-show-logo', 'change', function (e) { state.showLogo = e.target.checked; renderPreview(); });
    on('roster-show-summary', 'change', function (e) { state.showSummary = e.target.checked; renderPreview(); });
    on('roster-show-sig', 'change', function (e) { state.showSignature = e.target.checked; renderPreview(); });

    on('roster-add-col-btn', 'click', function () {
      state.writeCols.push({ label: 'คอลัมน์ ' + (state.writeCols.length + 1), width: 'md' });
      renderWriteColsEditor();
      renderPreview();
    });
    on('roster-switch-land-btn', 'click', function () {
      state.orientation = 'landscape';
      syncInputsFromState();
      renderPreview();
    });
    on('roster-do-print', 'click', function () {
      renderPreview();
      if (typeof global.print === 'function') global.print();
    });
    on('roster-do-csv', 'click', exportRosterCsv);
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeRosterModal();
    });
  }

  var api = {
    PRESETS: PRESETS,
    toThaiDigits: toThaiDigits,
    formatThaiClassroomOfficial: formatThaiClassroomOfficial,
    countGender: countGender,
    groupAndSortRoster: groupAndSortRoster,
    getCheckColumnHeaders: getCheckColumnHeaders,
    buildRosterSheetHtml: buildRosterSheetHtml,
    buildRosterCsv: buildRosterCsv,
    openRosterModal: openRosterModal,
    closeRosterModal: closeRosterModal
  };

  global.AcademicRosterPrint = Object.freeze(api);
  if (typeof global.document !== 'undefined') {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', wire);
    else wire();
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
