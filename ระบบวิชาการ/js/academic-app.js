(async function() {
  'use strict';
  var core = window.AcademicCore;
  var cardGen = window.SubstituteCard;
  var STORAGE_KEY = 'schoolPortalAcademicLocalV1';
  var schoolMode = document.documentElement?.dataset?.academicBackend === 'enabled';
  if (schoolMode) {
    var workspace = document.getElementById('academic-workspace');
    var access = document.getElementById('academic-access');
    var status = document.getElementById('academic-access-status');
    var login = document.getElementById('academic-access-login');
    workspace.hidden = true;
    access.hidden = false;
    login.addEventListener('click', function() {
      window.SchoolAuth.signInWithGoogle().catch(function() {
        status.textContent = 'เริ่มเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่';
      });
    });
    try {
      if (!window.AcademicBackend?.isBackendEnabled()) throw new Error('academic_backend_unavailable');
      var session = await window.SchoolAuth.getSession();
      if (!session) {
        status.textContent = 'กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน';
        login.hidden = false;
        return;
      }
      var initialYear = document.getElementById('reg-year').value;
      await window.AcademicBackend.loadStudents(initialYear);
    } catch (_) {
      status.textContent = 'ตรวจสิทธิ์หรือโหลดทะเบียนไม่สำเร็จ กรุณาโหลดหน้าใหม่หรือติดต่อผู้ดูแลระบบ';
      return;
    }
    access.hidden = true;
    workspace.dataset.authReady = "";
    workspace.hidden = false;
    document.getElementById('mode-badge').textContent = 'ใช้บัญชีโรงเรียน';
    document.getElementById('btn-load-demo').hidden = true;
    window.addEventListener('school-auth-changed', function(event) {
      if (event.detail?.signedIn === false) window.location.reload();
    });
  }


  var state = {
    academicYear: '2569',
    students: [],
    teachers: [
      { id: 't1', name: 'ครูสมชาย ใจดี', level_group: 'primary' },
      { id: 't2', name: 'ครูวิภา สอนเก่ง', level_group: 'primary' },
      { id: 't3', name: 'ครูนิตยา แสงทอง', level_group: 'primary' },
      { id: 't4', name: 'ครูประเสริฐ รักเรียน', level_group: 'primary' },
      { id: 't5', name: 'ครูกัลยา อนุบาล', level_group: 'kindergarten' },
      { id: 't6', name: 'ครูสุภาพร ปฐมวัย', level_group: 'kindergarten' }
    ],
    timetable: [],
    dutyBlocks: [],
    monthlyCounts: { t1: 1, t2: 2, t3: 0, t4: 1, t5: 0, t6: 1 },
    absentTeachers: [],
    assignments: {}
  };

  function loadLocal() {
    if (schoolMode) return;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.students)) state = Object.assign(state, parsed);
      }
    } catch (_) {}
  }
  function saveLocal() {
    if (schoolMode) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function teacherName(id) {
    var t = state.teachers.find(function(x) { return x.id === id; });
    return t ? t.name : id;
  }

  function currentYear() {
    var el = document.getElementById('reg-year');
    return (el && el.value) || state.academicYear || '2569';
  }

  async function loadDemoData() {
    if (state.students.length || state.timetable.length) {
      var ok = typeof window.schoolConfirm === 'function'
        ? await window.schoolConfirm({
            title: 'โหลดข้อมูลตัวอย่าง?',
            message: 'การโหลดข้อมูลตัวอย่างจะแทนที่ข้อมูลนักเรียนและตารางสอนที่เก็บไว้ในเครื่อง ยืนยันไหมครับ?',
            confirmText: 'แทนที่ด้วยตัวอย่าง',
            cancelText: 'ยกเลิก',
            danger: true
          })
        : window.confirm('การโหลดข้อมูลตัวอย่างจะแทนที่ข้อมูลนักเรียนและตารางสอนที่เก็บไว้ในเครื่อง ยืนยันไหมครับ?');
      if (!ok) return;
    }
    var yr = currentYear();
    state.students = [
      { academic_year: yr, school_student_number: '00142', prefix: 'ด.ช.', first_name: 'สมมติ', last_name: 'รักเรียน', level_group: 'primary', classroom: 'ป.4/1', student_no: 1, status: 'active' },
      { academic_year: yr, school_student_number: '00143', prefix: 'ด.ญ.', first_name: 'มานี', last_name: 'ใจดี', level_group: 'primary', classroom: 'ป.4/1', student_no: 2, status: 'active' },
      { academic_year: yr, school_student_number: '00201', prefix: 'ด.ช.', first_name: 'ต้นกล้า', last_name: 'ปฐมวัย', level_group: 'kindergarten', classroom: 'อ.3', student_no: 1, status: 'active' }
    ];
    state.timetable = [
      { level_group: 'primary', day_of_week: 1, slot_code: 'P1', classroom: 'ป.4', teacher_id: 't1', subject_label: 'คณิตศาสตร์' },
      { level_group: 'primary', day_of_week: 1, slot_code: 'P2', classroom: 'ป.5', teacher_id: 't1', subject_label: 'คณิตศาสตร์' },
      { level_group: 'primary', day_of_week: 1, slot_code: 'P6', classroom: 'ป.4', teacher_id: 't1', subject_label: 'ลูกเสือ' },
      { level_group: 'primary', day_of_week: 1, slot_code: 'P6', classroom: 'ป.5', teacher_id: 't1', subject_label: 'ลูกเสือ' },
      { level_group: 'primary', day_of_week: 1, slot_code: 'P1', classroom: 'ป.6', teacher_id: 't2', subject_label: 'ภาษาไทย' },
      { level_group: 'kindergarten', day_of_week: 1, slot_code: 'AM', classroom: 'อ.3', teacher_id: 't5', subject_label: 'กิจกรรมเสริมประสบการณ์' },
      { level_group: 'kindergarten', day_of_week: 1, slot_code: 'PM', classroom: 'อ.3', teacher_id: 't5', subject_label: 'กิจกรรมสร้างสรรค์' }
    ];
    state.dutyBlocks = [
      { teacher_id: 't3', day_of_week: 1, slot_code: 'P1', duty_type: 'lunch_prep', needs_cover_own_classes: false, note: 'เวรทำอาหารกลางวันเช้า' },
      { teacher_id: 't3', day_of_week: 1, slot_code: 'P2', duty_type: 'lunch_prep', needs_cover_own_classes: false, note: 'เวรทำอาหารกลางวันเช้า' }
    ];
    state.absentTeachers = [
      { teacher_id: 't1', absence_source: 'attendance_sync', absence_category: 'ไปราชการ' },
      { teacher_id: 't5', absence_source: 'manual', absence_category: 'ลา' }
    ];
    state.assignments = {};
    saveLocal();
    renderAll();
  }

  function renderRegistry() {
    var yr = currentYear();
    var q = (document.getElementById('reg-search').value || '').trim().toLowerCase();
    var lv = document.getElementById('reg-level-filter').value;
    var yearStudents = state.students.filter(function(s) { return (s.academic_year || '2569') === yr; });
    var active = yearStudents.filter(function(s) { return s.status === 'active'; });

    document.getElementById('st-total').textContent = active.length;
    document.getElementById('st-kg').textContent = active.filter(function(s) { return s.level_group === 'kindergarten'; }).length;
    document.getElementById('st-pr').textContent = active.filter(function(s) { return s.level_group === 'primary'; }).length;
    document.getElementById('st-inactive').textContent = yearStudents.length - active.length;

    var rows = yearStudents.filter(function(s) {
      if (lv && s.level_group !== lv) return false;
      if (!q) return true;
      return (s.school_student_number + ' ' + s.prefix + s.first_name + ' ' + s.last_name + ' ' + s.classroom).toLowerCase().indexOf(q) !== -1;
    });
    var tbody = document.getElementById('reg-tbody');
    tbody.innerHTML = rows.length ? rows.map(function(s) {
      var lvBadge = s.level_group === 'kindergarten' ? '<span class="chip chip-kg">อนุบาล</span>' : '<span class="chip chip-pr">ประถม</span>';
      var stLabel = s.status === 'active' ? 'กำลังเรียน' : (s.status === 'transferred' ? 'ย้ายออก' : 'จบการศึกษา');
      return '<tr>' +
        '<td class="mono">' + core.esc(s.school_student_number) + '</td>' +
        '<td>' + core.esc(s.prefix + s.first_name + ' ' + s.last_name) + '</td>' +
        '<td>' + lvBadge + '</td>' +
        '<td>' + core.esc(s.classroom) + '</td>' +
        '<td class="mono">' + (s.student_no != null ? core.esc(s.student_no) : '—') + '</td>' +
        '<td>' + core.esc(stLabel) + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--lg-ink-muted);padding:24px;">ยังไม่มีรายชื่อนักเรียนในปีการศึกษา ' + core.esc(yr) + ' — อัปโหลดไฟล์ Excel จาก Q-Info หรือกด "✨ โหลดข้อมูลตัวอย่าง"</td></tr>';
  }

  var _xlsxPromise = null;
  function ensureXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (_xlsxPromise) return _xlsxPromise;
    _xlsxPromise = new Promise(function(resolve, reject) {
      var s = document.createElement('script');
      s.src = '../ระบบบริหารงาน/vendor/xlsx-0.18.5.min.js';
      s.async = true;
      s.onload = function() {
        if (window.XLSX) resolve(window.XLSX);
        else { _xlsxPromise = null; reject(new Error('โหลดไลบรารีอ่านไฟล์ Excel ไม่สำเร็จ')); }
      };
      s.onerror = function() { _xlsxPromise = null; reject(new Error('ไม่สามารถโหลดไลบรารีอ่านไฟล์ Excel ได้')); };
      document.head.appendChild(s);
    });
    return _xlsxPromise;
  }

  function handleExcelUpload(e) {
    var files = Array.prototype.slice.call((e.target && e.target.files) || []);
    var box = document.getElementById('import-preview-area');
    if (!files.length) { box.innerHTML = ''; return; }
    if (!window.XLSX) {
      box.innerHTML = '<div class="reg-warn-box" style="margin-top:8px;">⏳ กำลังเตรียมตัวอ่านไฟล์ Excel...</div>';
    }

    ensureXlsx().then(function() {
      return Promise.all(files.map(function(file) {
      return new Promise(function(resolve) {
        var reader = new FileReader();
        reader.onload = function(ev) {
          try {
            var wb = window.XLSX.read(ev.target.result, { type: 'array', raw: false });
            var sheet = wb.Sheets[wb.SheetNames[0]];
            var matrix = window.XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
            resolve({ file: file, matrix: matrix });
          } catch (err) {
            resolve({ file: file, error: err && err.message ? err.message : 'รูปแบบไฟล์ไม่รองรับ' });
          }
        };
        reader.onerror = function() { resolve({ file: file, error: 'อ่านไฟล์ไม่สำเร็จ' }); };
        reader.readAsArrayBuffer(file);
      });
    })).then(function(results) {
      var allValid = [];
      var allInvalid = [];
      var allDuplicates = [];
      var allLeadZero = [];
      var seenGlobal = Object.create(null);
      var fileErrors = [];

      results.forEach(function(item) {
        if (item.error) { fileErrors.push(item.file.name + ': ' + item.error); return; }
        var matrix = item.matrix;
        if (!matrix || matrix.length < 2) { fileErrors.push(item.file.name + ': ไม่พบแถวข้อมูล'); return; }
        var hdrIdx = core.findHeaderRowIndex(matrix);
        var colMap = core.detectColumnMap(matrix[hdrIdx]);
        if (colMap.code === -1) { fileErrors.push(item.file.name + ': ไม่พบคอลัมน์เลขประจำตัวนักเรียน'); return; }
        var inferredRoom = core.inferClassroomFromFilename ? core.inferClassroomFromFilename(item.file.name) : '';
        var parsed = core.parseQinfoRows(matrix.slice(hdrIdx + 1), colMap, { defaultClassroom: inferredRoom });
        parsed.valid.forEach(function(row) {
          if (seenGlobal[row.school_student_number]) {
            allDuplicates.push({ file: item.file.name, code: row.school_student_number });
            return;
          }
          seenGlobal[row.school_student_number] = true;
          allValid.push(row);
        });
        parsed.invalid.forEach(function(inv) { allInvalid.push(Object.assign({ file: item.file.name }, inv)); });
        parsed.duplicates.forEach(function(dup) { allDuplicates.push(Object.assign({ file: item.file.name }, dup)); });
        parsed.leadingZeroSuspects.forEach(function(c) { allLeadZero.push(c); });
      });

      if (!allValid.length) {
        var errMsg = fileErrors.length ? fileErrors.map(core.esc).join(' · ') : 'ไม่พบแถวนักเรียนที่สมบูรณ์ในไฟล์ที่เลือก';
        box.innerHTML = '<div class="alert-box alert-warn">' + errMsg + '</div>';
        return;
      }

      var yr = currentYear();
      var yearExisting = state.students.filter(function(s) { return (s.academic_year || '2569') === yr; });
      // F1: Scope Soft Status diff and missing updates strictly to classrooms present in this upload batch
      var importedRooms = Object.create(null);
      allValid.forEach(function(row) { importedRooms[row.classroom] = true; });
      var scopedExisting = yearExisting.filter(function(st) { return !!importedRooms[st.classroom]; });
      var diff = core.computeImportDiff(scopedExisting, allValid);
      var warnZero = allLeadZero.length
        ? '<p style="margin-top:6px;">⚠️ พบเลขประจำตัวสั้นกว่า 4 หลัก (' + allLeadZero.slice(0, 3).map(core.esc).join(', ') + ') — ตรวจว่า Excel ไม่ได้ตัดเลข 0 นำหน้า</p>'
        : '';
      var warnErr = fileErrors.length
        ? '<p style="margin-top:6px;">⚠️ ข้ามไฟล์ที่อ่านไม่ได้: ' + fileErrors.map(core.esc).join(' · ') + '</p>'
        : '';
      // F2: List exact file names and row numbers for duplicate or invalid rows
      var detailItems = []
        .concat(allDuplicates.map(function(d) {
          return 'ซ้ำ: ' + d.file + (d.rowIndex ? ' แถว ' + d.rowIndex : '') + ' (รหัส ' + d.code + ')';
        }))
        .concat(allInvalid.map(function(inv) {
          return 'ไม่สมบูรณ์: ' + inv.file + ' แถว ' + inv.rowIndex + ' (' + inv.reason + ')';
        }));
      var detailHtml = detailItems.length
        ? '<ul style="margin:6px 0 0 18px;font-size:12.5px;font-weight:500;">' +
            detailItems.slice(0, 10).map(function(t) { return '<li>' + core.esc(t) + '</li>'; }).join('') +
            (detailItems.length > 10 ? '<li>…และอีก ' + (detailItems.length - 10) + ' รายการ</li>' : '') +
          '</ul>'
        : '';
      box.innerHTML =
        '<div class="alert-box alert-ok" style="margin-top:10px;">' +
          'อ่านแล้ว <strong>' + files.length + '</strong> ไฟล์ · พรีวิว Diff ปี ' + core.esc(yr) + ': เพิ่มใหม่ <strong>' + diff.added.length + '</strong> คน · อัปเดต <strong>' + diff.updated.length + '</strong> คน · หายไปจากไฟล์ <strong>' + diff.missing.length + '</strong> คน' +
          (allDuplicates.length ? ' · ซ้ำในชุดนำเข้า <strong>' + allDuplicates.length + '</strong> แถว' : '') +
          (allInvalid.length ? ' · ข้อมูลไม่สมบูรณ์ <strong>' + allInvalid.length + '</strong> แถว' : '') +
          warnZero + warnErr + detailHtml +
          '<div style="margin-top:10px;"><button type="button" class="btn btn-primary" id="btn-confirm-import">ยืนยันนำเข้า ' + allValid.length + ' รายการ</button></div>' +
        '</div>';
      document.getElementById('btn-confirm-import').addEventListener('click', async function() {
        var confirmBtn = document.getElementById('btn-confirm-import');
        var missingStatus = document.getElementById('missing-status-sel').value;
        var otherYears = state.students.filter(function(s) { return (s.academic_year || '2569') !== yr; });
        var backend = window.AcademicBackend;
        if (backend && backend.isBackendEnabled()) {
          // F3: Wait for authoritative RPC result before updating local state or showing success.
          if (confirmBtn) confirmBtn.disabled = true;
          var prevStatus = box.querySelector('[data-import-rpc-status]');
          if (!prevStatus) {
            prevStatus = document.createElement('p');
            prevStatus.setAttribute('data-import-rpc-status', '1');
            prevStatus.style.marginTop = '8px';
            box.appendChild(prevStatus);
          }
          prevStatus.textContent = '⏳ กำลังบันทึกทะเบียนนักเรียนลงฐานข้อมูล...';
          var rpcRes;
          try {
            rpcRes = await backend.importStudentsBatch(yr, allValid, missingStatus || null);
          } catch (err) {
            if (confirmBtn) confirmBtn.disabled = false;
            prevStatus.innerHTML = '<span style="color:#b45309;font-weight:700;">❌ บันทึกทะเบียนลงฐานข้อมูลไม่สำเร็จ (ยังไม่ได้เปลี่ยนแปลงข้อมูล): ' + core.esc(err && err.message ? err.message : 'กรุณาตรวจสอบสิทธิ์หรือลองใหม่') + '</span>';
            return;
          }
          var summaryExtra = rpcRes && typeof rpcRes === 'object'
            ? ' (เพิ่ม ' + (rpcRes.inserted || 0) + ' · อัปเดต ' + (rpcRes.updated || 0) + ' · เปลี่ยนสถานะ ' + (rpcRes.status_changed || 0) + ')'
            : '';
          try {
            var fresh = await backend.loadStudents(yr);
            if (Array.isArray(fresh)) {
              state.students = otherYears.concat(fresh);
            } else {
              var byCodeDb = Object.create(null);
              yearExisting.forEach(function(st) { byCodeDb[st.school_student_number] = st; });
              var seenDb = Object.create(null);
              allValid.forEach(function(row) {
                seenDb[row.school_student_number] = true;
                byCodeDb[row.school_student_number] = Object.assign({}, row, { academic_year: yr, status: 'active' });
              });
              if (missingStatus) {
                Object.keys(byCodeDb).forEach(function(code) {
                  if (byCodeDb[code].status === 'active' && importedRooms[byCodeDb[code].classroom] && !seenDb[code]) {
                    byCodeDb[code].status = missingStatus;
                  }
                });
              }
              state.students = otherYears.concat(Object.keys(byCodeDb).map(function(k) { return byCodeDb[k]; }));
            }
            saveLocal();
            box.innerHTML = '<div class="alert-box alert-ok">✅ บันทึกทะเบียนนักเรียนปีการศึกษา ' + core.esc(yr) + ' ลงฐานข้อมูลเรียบร้อยแล้ว' + core.esc(summaryExtra) + '</div>';
            e.target.value = '';
            renderRegistry();
          } catch (refreshErr) {
            e.target.value = '';
            box.innerHTML = '<div class="alert-box alert-warn">⚠️ บันทึกทะเบียนนักเรียนลงฐานข้อมูลสำเร็จแล้ว' + core.esc(summaryExtra) + ' แต่โหลดรายการล่าสุดกลับไม่สำเร็จ (' + core.esc(refreshErr && refreshErr.message ? refreshErr.message : 'กรุณารีเฟรชหน้าเพื่อดูข้อมูลล่าสุด') + ')</div>';
          }
          return;
        }
        var byCode = Object.create(null);
        yearExisting.forEach(function(st) { byCode[st.school_student_number] = st; });
        var seen = Object.create(null);
        allValid.forEach(function(row) {
          seen[row.school_student_number] = true;
          byCode[row.school_student_number] = Object.assign({}, row, { academic_year: yr, status: 'active' });
        });
        if (missingStatus) {
          Object.keys(byCode).forEach(function(code) {
            if (byCode[code].status === 'active' && importedRooms[byCode[code].classroom] && !seen[code]) {
              byCode[code].status = missingStatus;
            }
          });
        }
        state.students = otherYears.concat(Object.keys(byCode).map(function(k) { return byCode[k]; }));
        saveLocal();
        box.innerHTML = '<div class="alert-box alert-ok">✅ นำเข้าทะเบียนนักเรียนปีการศึกษา ' + core.esc(yr) + ' เรียบร้อยแล้ว (' + allValid.length + ' รายการ จาก ' + files.length + ' ไฟล์)</div>';
        e.target.value = '';
        renderRegistry();
      });
    });
    }).catch(function(err) {
      box.innerHTML = '<div class="reg-err-box" style="margin-top:8px;">❌ ' + core.esc(err && err.message || 'โหลดตัวอ่านไฟล์ Excel ไม่สำเร็จ') + '</div>';
    });
  }

  // F3: Return actual day of week (0=Sun, 6=Sat) without silently faking Monday
  function getSelectedDayOfWeek() {
    var val = document.getElementById('sub-date').value;
    var d = val ? new Date(val + 'T09:00:00') : new Date();
    return d.getDay();
  }

  function getSelectedDateKey() {
    return document.getElementById('sub-date').value || 'today';
  }

  function getSelectedDateLabel() {
    var val = document.getElementById('sub-date').value;
    var d = val ? new Date(val + 'T09:00:00') : new Date();
    return new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  }

  function slotAssignKey(dateKey, item) {
    return dateKey + '|' + item.level_group + '|' + item.slot_code + '|' + item.classroom;
  }

  function currentPlanObject() {
    var dow = getSelectedDayOfWeek();
    var dateKey = getSelectedDateKey();
    var queue = (dow >= 1 && dow <= 5) ? core.buildSubstituteQueue({
      dayOfWeek: dow,
      absentTeachers: state.absentTeachers,
      timetable: state.timetable,
      dutyBlocks: state.dutyBlocks
    }) : [];
    var slots = queue.map(function(item) {
      var key = slotAssignKey(dateKey, item);
      var assigned = state.assignments[key] || {};
      var resType = assigned.resolution_type || 'substitute_teacher';
      var subId = assigned.substitute_teacher_id || '';
      return Object.assign({}, item, {
        absent_teacher_name: teacherName(item.absent_teacher_id),
        resolution_type: resType,
        substitute_teacher_id: subId,
        substitute_teacher_name: subId ? teacherName(subId) : '',
        merge_target_classroom: assigned.merge_target_classroom || ''
      });
    });
    return {
      planDate: dateKey,
      dateLabel: getSelectedDateLabel(),
      absentList: state.absentTeachers.map(function(a) {
        return { name: teacherName(a.teacher_id), category: core.sanitizeAbsenceCategory(a.absence_category) };
      }),
      slots: slots
    };
  }

  function renderSubstitute() {
    var dow = getSelectedDayOfWeek();
    var dateKey = getSelectedDateKey();
    var chips = document.getElementById('absent-chips');
    chips.innerHTML = state.absentTeachers.length ? state.absentTeachers.map(function(a) {
      return '<span class="chip chip-pr">' + core.esc(teacherName(a.teacher_id)) + ' (' + core.esc(core.sanitizeAbsenceCategory(a.absence_category)) + ') ' +
        '<button type="button" data-rm-absent="' + core.esc(a.teacher_id) + '" style="border:none;background:none;color:inherit;cursor:pointer;font-weight:700;">×</button></span>';
    }).join('') : '<span style="font-size:13px;color:var(--lg-ink-muted);">ยังไม่ได้เลือกครูที่ไม่อยู่ในวันนี้</span>';

    chips.querySelectorAll('[data-rm-absent]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var prevSnap = {
          assignments: JSON.parse(JSON.stringify(state.assignments)),
          absentTeachers: state.absentTeachers.slice()
        };
        state.absentTeachers = state.absentTeachers.filter(function(x) { return x.teacher_id !== btn.dataset.rmAbsent; });
        saveLocal();
        renderSubstitute();
        persistSubstitutePlanToBackend(prevSnap);
      });
    });

    var container = document.getElementById('sub-slots-container');
    if (dow === 0 || dow === 6) {
      document.getElementById('lunch-duty-alerts').innerHTML = '';
      container.innerHTML = '<div class="alert-box alert-warn">📅 วันที่เลือกเป็นวันหยุดเสาร์–อาทิตย์ ไม่มีตารางเรียนปกติครับ กรุณาเลือกวันจันทร์–ศุกร์</div>';
      refreshCardCanvas();
      return;
    }

    var absentIds = state.absentTeachers.map(function(a) { return a.teacher_id; });
    var lunchAlerts = core.getLunchDutyAlerts(absentIds, state.dutyBlocks, dow);
    document.getElementById('lunch-duty-alerts').innerHTML = lunchAlerts.map(function(al) {
      return '<div class="alert-box alert-warn">⚠️ ' + core.esc(teacherName(al.teacher_id)) + ' ติดเวรทำอาหารกลางวันวันนี้ — โปรดประสานเปลี่ยนเวรครัวด้วยครับ</div>';
    }).join('');

    var queue = core.buildSubstituteQueue({
      dayOfWeek: dow,
      absentTeachers: state.absentTeachers,
      timetable: state.timetable,
      dutyBlocks: state.dutyBlocks
    });
    if (!queue.length) {
      container.innerHTML = '<div class="alert-box">ยังไม่มีคาบเรียนของครูที่ไม่อยู่ในวันดังกล่าว (ลองเลือกวันจันทร์หรือกด "✨ โหลดข้อมูลตัวอย่าง")</div>';
    } else {
      container.innerHTML = queue.map(function(item) {
        var key = slotAssignKey(dateKey, item);
        var assigned = state.assignments[key] || {};
        // F2: Exclude teachers already assigned to cover another room in the same slot_code on this date
        var alreadyAssignedIds = [];
        queue.forEach(function(other) {
          var oKey = slotAssignKey(dateKey, other);
          if (oKey !== key && other.slot_code === item.slot_code) {
            var oAss = state.assignments[oKey];
            if (oAss && oAss.substitute_teacher_id) alreadyAssignedIds.push(oAss.substitute_teacher_id);
          }
        });
        var cands = core.rankSubstituteCandidates({
          slot: item,
          teachers: state.teachers,
          absentIds: absentIds,
          alreadyAssignedIds: alreadyAssignedIds,
          timetable: state.timetable,
          dutyBlocks: state.dutyBlocks,
          monthlyCounts: state.monthlyCounts,
          dayOfWeek: dow
        });
        var meta = core.getSlotMeta(item.level_group, item.slot_code);
        var optsHtml = '<option value="">— เลือกครูสอนแทน / วิธีจัดแทน —</option>' +
          cands.map(function(c) {
            var val = 'sub:' + c.id;
            var sel = (assigned.resolution_type !== 'merge_classroom' && assigned.substitute_teacher_id === c.id) ? ' selected' : '';
            var tag = c.dutyBlocked ? ' [' + c.dutyLabel + ' — ข้ามอัตโนมัติ]' : ' (เดือนนี้ ' + c.monthlyCount + ' คาบ)';
            return '<option value="' + core.esc(val) + '"' + sel + '>' + core.esc(c.name + tag) + '</option>';
          }).join('') +
          '<option value="merge:ป.ใกล้เคียง"' + (assigned.resolution_type === 'merge_classroom' ? ' selected' : '') + '>🔀 ควบรวมห้องเรียนชั่วคราว</option>';

        return '<div class="sub-slot-card">' +
          '<div>' +
            '<span class="chip ' + (item.level_group === 'kindergarten' ? 'chip-kg' : 'chip-pr') + '">' + (item.level_group === 'kindergarten' ? 'อนุบาล' : 'ประถม') + ' · ' + core.esc(meta.label) + ' (' + core.esc(meta.time) + ')</span>' +
            '<div style="font-size:16px;font-weight:700;margin-top:4px;">' + core.esc(item.classroom + ' · ' + item.subject_label) + '</div>' +
            '<div style="font-size:13px;color:var(--lg-ink-muted);">ครูเจ้าของคาบ: ' + core.esc(teacherName(item.absent_teacher_id)) + ' (' + core.esc(item.absence_category) + ')</div>' +
          '</div>' +
          '<div>' +
            '<select class="sel" style="width:100%;" data-assign-key="' + core.esc(key) + '">' + optsHtml + '</select>' +
          '</div>' +
        '</div>';
      }).join('');

      container.querySelectorAll('[data-assign-key]').forEach(function(sel) {
        sel.addEventListener('change', function() {
          var prevAssignments = JSON.parse(JSON.stringify(state.assignments));
          var val = sel.value;
          if (!val) delete state.assignments[sel.dataset.assignKey];
          else if (val.indexOf('merge:') === 0) {
            state.assignments[sel.dataset.assignKey] = { resolution_type: 'merge_classroom', merge_target_classroom: val.slice(6) };
          } else if (val.indexOf('sub:') === 0) {
            state.assignments[sel.dataset.assignKey] = { resolution_type: 'substitute_teacher', substitute_teacher_id: val.slice(4) };
          }
          saveLocal();
          renderSubstitute();
          persistSubstitutePlanToBackend(prevAssignments);
        });
      });
    }
    refreshCardCanvas();
  }

  function refreshCardCanvas() {
    var canvas = document.getElementById('sub-card-canvas');
    cardGen.renderSubstituteCard(canvas, currentPlanObject());
  }

  function renderSetup() {
    var selHtml = state.teachers.map(function(t) {
      return '<option value="' + core.esc(t.id) + '">' + core.esc(t.name) + '</option>';
    }).join('');
    document.getElementById('add-absent-teacher').innerHTML = selHtml;
    document.getElementById('duty-teacher').innerHTML = selHtml;
    var ttTeacherEl = document.getElementById('tt-teacher');
    if (ttTeacherEl) ttTeacherEl.innerHTML = selHtml;

    var dayNames = { 1: 'จันทร์', 2: 'อังคาร', 3: 'พุธ', 4: 'พฤหัสบดี', 5: 'ศุกร์' };
    document.getElementById('duty-list').innerHTML = state.dutyBlocks.length ? state.dutyBlocks.map(function(b, i) {
      return '<span class="chip chip-duty" style="margin:3px;">🍱 ' + core.esc(teacherName(b.teacher_id)) + ' · ' + (dayNames[b.day_of_week] || '') + ' ' + core.esc(b.slot_code) +
        (b.needs_cover_own_classes ? ' (แทนคาบตัวเองด้วย)' : '') +
        ' <button type="button" data-rm-duty="' + i + '" style="border:none;background:none;color:inherit;cursor:pointer;font-weight:700;">×</button></span>';
    }).join('') : '<span style="font-size:13px;color:var(--lg-ink-muted);">ยังไม่ได้ตั้งเวรอาหารกลางวัน</span>';

    document.getElementById('duty-list').querySelectorAll('[data-rm-duty]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var prevSnap = { timetable: state.timetable.slice(), dutyBlocks: state.dutyBlocks.slice() };
        state.dutyBlocks.splice(Number(btn.dataset.rmDuty), 1);
        saveLocal();
        renderSetup();
        renderSubstitute();
        persistTimetableToBackend(prevSnap);
      });
    });

    var ttBody = document.getElementById('timetable-tbody');
    ttBody.innerHTML = state.timetable.length ? state.timetable.map(function(t, idx) {
      var meta = core.getSlotMeta(t.level_group, t.slot_code);
      return '<tr><td>' + (t.level_group === 'kindergarten' ? 'อนุบาล' : 'ประถม') + '</td>' +
        '<td>' + (dayNames[t.day_of_week] || t.day_of_week) + '</td>' +
        '<td>' + core.esc(meta.label + ' (' + meta.time + ')') + '</td>' +
        '<td>' + core.esc(t.classroom) + '</td>' +
        '<td>' + core.esc(t.subject_label) + '</td>' +
        '<td>' + core.esc(teacherName(t.teacher_id)) + '</td>' +
        '<td><button type="button" class="btn" data-rm-tt="' + idx + '" style="min-height:32px;padding:4px 10px;font-size:12.5px;">ลบ</button></td></tr>';
    }).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--lg-ink-muted);padding:20px;">ยังไม่มีตารางสอนปกติ — เพิ่มคาบสอนด้านบน หรือกด "✨ โหลดข้อมูลตัวอย่าง"</td></tr>';
    ttBody.querySelectorAll('[data-rm-tt]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var prevSnap = { timetable: state.timetable.slice(), dutyBlocks: state.dutyBlocks.slice() };
        state.timetable.splice(Number(btn.dataset.rmTt), 1);
        saveLocal();
        renderSetup();
        renderSubstitute();
        persistTimetableToBackend(prevSnap);
      });
    });
  }

  function renderAll() {
    renderSetup();
    renderRegistry();
    renderSubstitute();
  }

  document.querySelectorAll('.tab-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      document.querySelectorAll('.tab-btn').forEach(function(b) {
        var on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      ['registry', 'scheduler', 'substitute', 'setup', 'randomizer'].forEach(function(id) {
        var panel = document.getElementById('tab-' + id);
        if (panel) panel.hidden = (id !== btn.dataset.tab);
      });
      if (btn.dataset.tab === 'substitute') refreshCardCanvas();
      if (btn.dataset.tab === 'randomizer') {
        var chaomMsg = document.getElementById('acad-chaom-msg');
        if (chaomMsg) chaomMsg.textContent = 'เลือกโหมดเกมด้านล่างแล้วกด "เริ่มสุ่ม" ได้เลยครับ! กดเต็มจอเวลาฉายขึ้นทีวีหน้าห้องจะชัดมากครับ';
        if (window.AcademicRandomizer) window.AcademicRandomizer.refresh();
      }
    });
  });

  document.getElementById('btn-load-demo').addEventListener('click', loadDemoData);
  document.getElementById('reg-year').addEventListener('change', function() {
    state.academicYear = currentYear();
    saveLocal();
    renderRegistry();
    syncFromBackend();
  });
  document.getElementById('reg-search').addEventListener('input', renderRegistry);
  document.getElementById('reg-level-filter').addEventListener('change', renderRegistry);
  document.getElementById('qinfo-file-input').addEventListener('change', handleExcelUpload);
  document.getElementById('sub-date').addEventListener('change', function() {
    if (window.AcademicBackend && window.AcademicBackend.isBackendEnabled()) {
      state.absentTeachers = [];
    }
    renderSubstitute();
    syncFromBackend();
  });

  document.getElementById('btn-add-absent').addEventListener('click', function() {
    var tid = document.getElementById('add-absent-teacher').value;
    var cat = document.getElementById('add-absent-cat').value;
    if (!tid) return;
    if (!state.absentTeachers.some(function(x) { return x.teacher_id === tid; })) {
      state.absentTeachers.push({ teacher_id: tid, absence_source: 'manual', absence_category: core.sanitizeAbsenceCategory(cat) });
      saveLocal();
      renderSubstitute();
    }
  });

  document.getElementById('btn-sync-leave').addEventListener('click', async function() {
    var status = document.getElementById('export-status');
    var backend = window.AcademicBackend;
    if (!backend || !backend.isBackendEnabled()) {
      status.textContent = 'โหมดในเครื่อง: พร้อมเชื่อมระบบลงเวลาทันทีเมื่อเปิด ACADEMIC_BACKEND_ENABLED (ดึงเฉพาะสถานะ ลา/ไปราชการ แบบ Read-Only ตาม PDPA)';
      return;
    }
    status.textContent = '⏳ กำลังดึงข้อมูลใบลาที่อนุมัติแล้วจากระบบลงเวลา...';
    try {
      var res = await backend.fetchApprovedLeavesForDate(getSelectedDateKey(), state.teachers);
      if (!res) return;
      var addedCount = 0;
      res.matched.forEach(function(item) {
        if (!state.absentTeachers.some(function(x) { return x.teacher_id === item.teacher_id; })) {
          state.absentTeachers.push(item);
          addedCount++;
        }
      });
      saveLocal();
      renderSubstitute();
      status.textContent = '✅ ดึงใบลาจากระบบลงเวลาแล้ว (เพิ่ม ' + addedCount + ' คน' +
        (res.unmatched.length ? ' · ชื่อยังไม่ตรงทำเนียบ ' + res.unmatched.length + ' คน' : '') + ')';
    } catch (err) {
      status.textContent = '⚠️ ดึงใบลาไม่สำเร็จ: ' + (err && err.message ? err.message : 'กรุณาตรวจสอบสิทธิ์');
    }
  });

  var dlTtBtn = document.getElementById('btn-dl-tt-template');
  if (dlTtBtn) {
    dlTtBtn.addEventListener('click', function() {
      var prTeacher = state.teachers.find(function(t) { return t.level_group !== 'kindergarten'; }) || state.teachers[0];
      var kgTeacher = state.teachers.find(function(t) { return t.level_group === 'kindergarten'; }) || prTeacher;
      var samplePr = prTeacher ? prTeacher.name : 'ครูสมชาย ใจดี';
      var sampleKg = kgTeacher ? kgTeacher.name : 'ครูกัลยา อนุบาล';
      var csv = [
        '\uFEFFระดับ,วัน,คาบ,ชั้น,วิชา/กิจกรรม,ครูผู้สอน',
        'ประถม,จันทร์,P1,ป.4,คณิตศาสตร์,' + samplePr,
        'ประถม,จันทร์,P6,ป.4,ลูกเสือ,' + samplePr,
        'ประถม,จันทร์,P6,ป.5,ลูกเสือ,' + samplePr,
        'อนุบาล,จันทร์,AM,อ.3,กิจกรรมเสริมประสบการณ์,' + sampleKg
      ].join(String.fromCharCode(10));
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'แม่แบบตารางสอน-บ้านท่าชะอม.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(url); }, 800);
    });
  }

  var ttFileInput = document.getElementById('tt-file-input');
  if (ttFileInput) {
    ttFileInput.addEventListener('change', function(e) {
      var file = e.target && e.target.files && e.target.files[0];
      var msgEl = document.getElementById('tt-import-status');
      if (!file || !core.parseTimetableRows) return;
      if (msgEl && !window.XLSX) msgEl.textContent = '⏳ กำลังเตรียมตัวอ่านไฟล์ Excel...';
      ensureXlsx().then(function() {
      var reader = new FileReader();
      reader.onload = function(ev) {
        try {
          var wb = window.XLSX.read(ev.target.result, { type: 'array', raw: false });
          var matrix = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
          var parsed = core.parseTimetableRows(matrix, state.teachers);
          var added = 0;
          var skippedDup = 0;
          var prevSnap = { timetable: state.timetable.slice(), dutyBlocks: state.dutyBlocks.slice() };
          var seenSlotKeys = Object.create(null);
          state.timetable.forEach(function(t) {
            seenSlotKeys[Number(t.day_of_week) + '|' + t.slot_code + '|' + t.classroom] = true;
          });
          parsed.valid.forEach(function(item) {
            var k = item.day_of_week + '|' + item.slot_code + '|' + item.classroom;
            if (seenSlotKeys[k]) {
              skippedDup++;
              return;
            }
            seenSlotKeys[k] = true;
            state.timetable.push(item);
            added++;
          });
          saveLocal();
          renderSetup();
          renderSubstitute();
          persistTimetableToBackend(prevSnap).then(function(ok) {
            if (ok && msgEl) {
              msgEl.textContent = '✅ นำเข้าตารางสอนเพิ่ม ' + added + ' คาบ' +
                (skippedDup ? ' (ข้ามคาบซ้ำ ' + skippedDup + ' แถว)' : '') +
                (parsed.invalid.length ? ' (ข้ามแถวไม่สมบูรณ์/ไม่พบครู ' + parsed.invalid.length + ' แถว)' : '');
            }
          });
          e.target.value = '';
        } catch (err) {
          if (msgEl) msgEl.textContent = '⚠️ อ่านไฟล์ตารางสอนไม่ได้: ' + (err && err.message ? err.message : '');
        }
      };
      reader.readAsArrayBuffer(file);
      }).catch(function(err) {
        if (msgEl) msgEl.textContent = '❌ ' + (err && err.message || 'โหลดตัวอ่านไฟล์ Excel ไม่สำเร็จ');
      });
    });
  }

  var addTtBtn = document.getElementById('btn-add-timetable');
  if (addTtBtn) {
    addTtBtn.addEventListener('click', function() {
      var lv = document.getElementById('tt-level').value;
      var dow = Number(document.getElementById('tt-day').value);
      var slot = document.getElementById('tt-slot').value;
      var room = document.getElementById('tt-room').value.trim();
      var subj = document.getElementById('tt-subject').value.trim();
      var tid = document.getElementById('tt-teacher').value;
      if (!room || !subj) {
        if (typeof window.schoolToast === 'function') window.schoolToast('กรุณากรอกชั้นเรียนและชื่อวิชา/กิจกรรมให้ครบครับ', 'err');
        return;
      }
      if ((lv === 'primary' && (slot === 'AM' || slot === 'PM')) ||
          (lv === 'kindergarten' && slot !== 'AM' && slot !== 'PM')) {
        if (typeof window.schoolToast === 'function') window.schoolToast('ช่วงคาบไม่ตรงกับระดับชั้นที่เลือก (ประถมใช้ คาบ 1–6, อนุบาลใช้ เช้า/บ่าย)', 'err');
        return;
      }
      var dupRoom = state.timetable.some(function(t) {
        return Number(t.day_of_week) === dow && t.slot_code === slot && t.classroom === room;
      });
      if (dupRoom) {
        if (typeof window.schoolToast === 'function') window.schoolToast('ห้อง ' + room + ' มีคาบสอนในวันและคาบนี้อยู่แล้วครับ', 'err');
        return;
      }
      var prevSnap = { timetable: state.timetable.slice(), dutyBlocks: state.dutyBlocks.slice() };
      state.timetable.push({ level_group: lv, day_of_week: dow, slot_code: slot, classroom: room, subject_label: subj, teacher_id: tid });
      document.getElementById('tt-room').value = '';
      document.getElementById('tt-subject').value = '';
      saveLocal();
      renderSetup();
      renderSubstitute();
      persistTimetableToBackend(prevSnap);
    });
  }

  // F4: Deduplicate duty blocks before adding
  document.getElementById('btn-add-duty').addEventListener('click', function() {
    var tid = document.getElementById('duty-teacher').value;
    var dow = Number(document.getElementById('duty-day').value);
    var slot = document.getElementById('duty-slot').value;
    var coverOwn = document.getElementById('duty-cover-own').checked;
    var exists = state.dutyBlocks.some(function(b) {
      return b.teacher_id === tid && Number(b.day_of_week) === dow && b.slot_code === slot && b.duty_type === 'lunch_prep';
    });
    if (exists) return;
    var prevSnap = { timetable: state.timetable.slice(), dutyBlocks: state.dutyBlocks.slice() };
    state.dutyBlocks.push({
      teacher_id: tid,
      day_of_week: dow,
      slot_code: slot,
      duty_type: 'lunch_prep',
      needs_cover_own_classes: coverOwn,
      note: 'เวรทำอาหารกลางวันช่วงเช้า'
    });
    saveLocal();
    renderSetup();
    renderSubstitute();
    persistTimetableToBackend(prevSnap);
  });

  var setStatus = function(txt) { document.getElementById('export-status').textContent = txt; };
  document.getElementById('btn-share-png').addEventListener('click', async function() {
    try {
      var res = await cardGen.shareCardPng(document.getElementById('sub-card-canvas'), 'ตารางสอนแทน-' + getSelectedDateKey() + '.png');
      setStatus(res === 'shared' ? '✅ แชร์การ์ดตารางสอนแทนเรียบร้อยแล้ว' : '✅ บันทึกไฟล์ PNG เรียบร้อยแล้ว (ส่งต่อเข้า LINE ได้ทันที)');
    } catch (err) { setStatus('❌ ' + (err && err.message ? err.message : 'แชร์ไม่สำเร็จ')); }
  });
  document.getElementById('btn-download-png').addEventListener('click', async function() {
    try {
      await cardGen.downloadCardPng(document.getElementById('sub-card-canvas'), 'ตารางสอนแทน-' + getSelectedDateKey() + '.png');
      setStatus('✅ บันทึกไฟล์ PNG เรียบร้อยแล้ว');
    } catch (err) { setStatus('❌ ' + (err && err.message ? err.message : 'บันทึกไม่สำเร็จ')); }
  });
  document.getElementById('btn-copy-png').addEventListener('click', function() {
    cardGen.copyCardPngSafariSafe(document.getElementById('sub-card-canvas'))
      .then(function() { setStatus('✅ คัดลอกรูปภาพการ์ดแล้ว — กดวางในกลุ่ม LINE ได้ทันที'); })
      .catch(function(err) { setStatus('⚠️ ' + (err && err.message ? err.message : 'คัดลอกรูปไม่สำเร็จ')); });
  });
  document.getElementById('btn-copy-text').addEventListener('click', async function() {
    try {
      await navigator.clipboard.writeText(core.formatLineSummaryText(currentPlanObject()));
      setStatus('✅ คัดลอกข้อความสรุปตารางสอนแทนแล้ว');
    } catch (_) { setStatus('⚠️ คัดลอกข้อความไม่สำเร็จ'); }
  });

  // F3: Default to next Monday if opened on Saturday/Sunday
  var d = new Date();
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  else if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  var p2 = function(n) { return String(n).padStart(2, '0'); };
  document.getElementById('sub-date').value = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());

  // Read-only fetch of real staff from staff_directory via Portal's shared config (no hardcoded credentials)
  function syncStaffDirectory() {
    if (typeof fetch !== 'function') return;
    var supaUrl = '';
    var anonKey = '';
    try {
      supaUrl = window.SUPABASE_URL || (window.parent && window.parent !== window && window.parent.SUPABASE_URL) || '';
      anonKey = window.SUPABASE_ANON_KEY || (window.parent && window.parent !== window && window.parent.SUPABASE_ANON_KEY) || '';
    } catch (_) {}
    if (!supaUrl || !anonKey) return;
    fetch(supaUrl + '/rest/v1/staff_directory?select=id,full_name,position,display_order&order=display_order.asc,full_name.asc', {
      headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey }
    })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(rows) {
        if (!Array.isArray(rows) || !rows.length) return;
        var mapped = rows
          .filter(function(p) { return p && p.full_name && String(p.full_name).trim(); })
          .map(function(p) {
            var name = String(p.full_name).trim();
            var pos = String(p.position || '');
            var lv = /(อนุบาล|ปฐมวัย)/.test(pos) ? 'kindergarten' : 'primary';
            var stableId = p.id ? 'staff_' + String(p.id) : 'staff_' + name;
            return { id: stableId, name: name, level_group: lv, position: pos };
          });
        if (!mapped.length) return;
        var hasDemoIds = state.timetable.some(function(t) { return /^t[1-6]$/.test(t.teacher_id); });
        state.teachers = hasDemoIds ? mapped.concat(state.teachers) : mapped;
        var badge = document.getElementById('mode-badge');
        if (badge) badge.textContent = 'เชื่อมรายชื่อครูจริง (' + mapped.length + ' คน)';
        renderSetup();
        renderSubstitute();
      })
      .catch(function() { /* offline/local fallback keeps default sample teachers */ });
  }

  function persistTimetableToBackend(prevSnapshot) {
    var backend = window.AcademicBackend;
    if (!backend || !backend.isBackendEnabled()) return Promise.resolve(true);
    var msgEl = document.getElementById('tt-import-status');
    if (msgEl) msgEl.textContent = '⏳ กำลังบันทึกตารางสอนและเวรลงฐานข้อมูล...';
    return backend.saveTimetable(currentYear(), 1, state.timetable, state.dutyBlocks)
      .then(function() {
        if (msgEl) msgEl.textContent = '✅ บันทึกตารางสอนและเวรลงฐานข้อมูลแล้ว';
        return true;
      })
      .catch(function(err) {
        // F5: Roll back optimistic local state when DB rejects persistence.
        if (prevSnapshot) {
          state.timetable = prevSnapshot.timetable;
          state.dutyBlocks = prevSnapshot.dutyBlocks;
          saveLocal();
          renderSetup();
          renderSubstitute();
        }
        if (msgEl) msgEl.textContent = '❌ บันทึกตารางสอนลงฐานข้อมูลไม่สำเร็จ (คืนค่าเดิมแล้ว): ' + (err && err.message ? err.message : 'กรุณาตรวจสอบสิทธิ์หรือลองใหม่');
        return false;
      });
  }

  function persistSubstitutePlanToBackend(prevAssignments) {
    var backend = window.AcademicBackend;
    if (!backend || !backend.isBackendEnabled()) return Promise.resolve(true);
    var msgEl = document.getElementById('export-status');
    if (msgEl) msgEl.textContent = '⏳ กำลังบันทึกร่างแผนสอนแทนลงฐานข้อมูล...';
    var plan = currentPlanObject();
    // F1: Filter out unassigned slots so SQL 35 CHECK constraint is never violated on partial drafts.
    var assignedSlots = plan.slots.filter(function(s) {
      if (s.resolution_type === 'merge_classroom') return !!s.merge_target_classroom;
      return !!s.substitute_teacher_id;
    });
    return backend.saveSubstitutePlan(plan.planDate, currentYear(), 1, 'draft', assignedSlots)
      .then(function() {
        if (msgEl) msgEl.textContent = '✅ บันทึกร่างแผนสอนแทนลงฐานข้อมูลแล้ว (' + assignedSlots.length + ' คาบ)';
        return true;
      })
      .catch(function(err) {
        if (prevAssignments) {
          if (prevAssignments.assignments && Array.isArray(prevAssignments.absentTeachers)) {
            state.assignments = prevAssignments.assignments;
            state.absentTeachers = prevAssignments.absentTeachers;
          } else {
            state.assignments = prevAssignments;
          }
          saveLocal();
          renderSubstitute();
        }
        if (msgEl) msgEl.textContent = '❌ บันทึกแผนสอนแทนลงฐานข้อมูลไม่สำเร็จ (คืนค่าเดิมแล้ว): ' + (err && err.message ? err.message : 'กรุณาตรวจสอบสิทธิ์หรือลองใหม่');
        return false;
      });
  }

  var syncSeq = 0;

  function syncFromBackend() {
    var backend = window.AcademicBackend;
    if (!backend || !backend.isBackendEnabled()) return;
    var seq = ++syncSeq;
    var yr = currentYear();
    var reqDateKey = getSelectedDateKey();
    Promise.all([
      backend.loadStudents(yr).catch(function() { return null; }),
      backend.loadTimetable(yr, 1).catch(function() { return null; }),
      backend.loadSubstitutePlan(reqDateKey)
        .then(function(data) { return { ok: true, data: data }; })
        .catch(function() { return { ok: false, data: null }; })
    ]).then(function(res) {
      if (seq !== syncSeq) return;
      var students = res[0];
      var ttData = res[1];
      var planRes = res[2];
      var changed = false;
      if (Array.isArray(students)) {
        var otherYears = state.students.filter(function(s) { return (s.academic_year || '2569') !== yr; });
        state.students = otherYears.concat(students);
        changed = true;
      }
      if (ttData && Array.isArray(ttData.timetable)) {
        state.timetable = ttData.timetable;
        if (Array.isArray(ttData.duty_blocks)) state.dutyBlocks = ttData.duty_blocks;
        changed = true;
      }
      if (planRes && planRes.ok) {
        var planData = planRes.data;
        var prefix = reqDateKey + '|';
        Object.keys(state.assignments).forEach(function(k) {
          if (k.indexOf(prefix) === 0) delete state.assignments[k];
        });
        state.absentTeachers = [];
        if (planData) {
          if (planData.monthly_counts && typeof planData.monthly_counts === 'object') {
            state.monthlyCounts = planData.monthly_counts;
          }
          if (Array.isArray(planData.slots)) {
            planData.slots.forEach(function(sl) {
              var key = slotAssignKey(reqDateKey, sl);
              state.assignments[key] = sl.resolution_type === 'merge_classroom'
                ? { resolution_type: 'merge_classroom', merge_target_classroom: sl.merge_target_classroom || '' }
                : { resolution_type: sl.resolution_type || 'substitute_teacher', substitute_teacher_id: sl.substitute_teacher_id || '' };
              if (sl.absent_teacher_id && !state.absentTeachers.some(function(x) { return x.teacher_id === sl.absent_teacher_id; })) {
                state.absentTeachers.push({
                  teacher_id: sl.absent_teacher_id,
                  absence_source: sl.absence_source || 'manual',
                  absence_category: core.sanitizeAbsenceCategory(sl.absence_category)
                });
              }
            });
          }
        }
        changed = true;
      }
      if (changed) {
        saveLocal();
        renderAll();
      }
    });
  }

  loadLocal();
  if (state.academicYear) document.getElementById('reg-year').value = state.academicYear;
  var _origRenderAll = renderAll;
  renderAll = function () {
    _origRenderAll();
    try { window.dispatchEvent(new CustomEvent('academic:statechange')); } catch (e) {}
  };
  window.AcademicAppBridge = {
    getSnapshot: function () {
      return {
        academicYear: state.academicYear,
        students: (state.students || []).slice(),
        teachers: (state.teachers || []).slice(),
        timetable: (state.timetable || []).slice(),
        dutyBlocks: (state.dutyBlocks || []).slice(),
        absentTeachers: (state.absentTeachers || []).slice(),
        assignments: Object.assign({}, state.assignments || {}),
        dateKey: getSelectedDateKey()
      };
    },
    updateStudentLocal: function (payload) {
      var code = String(payload.school_student_number || '').trim();
      var yr = String(payload.academic_year || state.academicYear || '2569');
      var target = (state.students || []).find(function (s) {
        return String(s.school_student_number) === code && String(s.academic_year || yr) === yr;
      });
      if (!target) return false;
      if (payload.prefix) target.prefix = String(payload.prefix).trim();
      if (payload.first_name) target.first_name = String(payload.first_name).trim();
      if (payload.last_name) target.last_name = String(payload.last_name).trim();
      if (payload.classroom) {
        target.classroom = String(payload.classroom).trim();
        target.level_group = target.classroom.indexOf('อ.') === 0 ? 'kindergarten' : 'primary';
      }
      if (payload.student_no !== undefined && payload.student_no !== '') target.student_no = Number(payload.student_no);
      if (payload.status) target.status = String(payload.status);
      saveLocal();
      renderAll();
      return true;
    },
    promoteLocal: function (fromYear, toYear) {
      // รองรับทั้งห้องปกติ (อ.1–อ.3, ป.1–ป.6) และห้องทับ (/1, /2) ในโหมด Local ให้ตรงกับพรีวิว
      function computeNextRoom(room) {
        var r = String(room || '').trim();
        var m = r.match(/^(อ|ป)\.(\d+)(\/\d+)?$/);
        if (!m) return null;
        var lv = m[1], n = Number(m[2]), sec = m[3] || '';
        if (lv === 'อ' && (n < 1 || n > 3)) return null;
        if (lv === 'ป' && (n < 1 || n > 6)) return null;
        if (lv === 'อ' && n === 3) return 'ป.1' + sec;
        if (lv === 'อ') return 'อ.' + (n + 1) + sec;
        if (lv === 'ป' && n === 6) return 'GRADUATED';
        return 'ป.' + (n + 1) + sec;
      }
      var promoted = 0, graduated = 0;
      var existingTo = {};
      (state.students || []).forEach(function (s) {
        if (String(s.academic_year) === String(toYear)) existingTo[String(s.school_student_number)] = true;
      });
      var toAdd = [];
      (state.students || []).forEach(function (s) {
        if (String(s.academic_year || fromYear) !== String(fromYear) || s.status !== 'active') return;
        var nx = computeNextRoom(s.classroom);
        if (nx === 'GRADUATED') {
          s.status = 'graduated';
          graduated++;
        } else if (nx && !existingTo[String(s.school_student_number)]) {
          toAdd.push(Object.assign({}, s, {
            academic_year: String(toYear),
            classroom: nx,
            level_group: nx.indexOf('อ.') === 0 ? 'kindergarten' : 'primary',
            status: 'active'
          }));
          promoted++;
        }
      });
      state.students = (state.students || []).concat(toAdd);
      saveLocal();
      renderAll();
      return { promoted_count: promoted, graduated_count: graduated };
    },
    applyGeneratedTimetable: function (entries, meta) {
      if (!Array.isArray(entries) || !entries.length) return;
      var m = meta || {};
      if (Array.isArray(m.teachers) && m.teachers.length) {
        state.teachers = m.teachers.map(function (t) {
          return {
            id: String(t.email || t.id || ''),
            name: String(t.name || t.email || ''),
            homeroom: String(t.homeroom || '')
          };
        }).filter(function (t) { return t.id; });
      }
      if (Array.isArray(m.dutyBlocks)) {
        state.dutyBlocks = m.dutyBlocks.map(function (d) {
          return {
            teacher_id: String(d.teacher_id || d.teacher_email || ''),
            day_of_week: Number(d.day_of_week),
            slot_code: String(d.slot_code || '').toUpperCase(),
            cover_own_class: !!d.cover_own_class
          };
        }).filter(function (d) { return d.teacher_id && d.day_of_week && d.slot_code; });
      }
      state.timetable = entries.map(function (e) {
        return {
          level_group: e.level_group || e.level || 'primary',
          day_of_week: Number(e.day_of_week),
          slot_code: String(e.slot_code || '').toUpperCase(),
          classroom: String(e.classroom || ''),
          teacher_id: String(e.teacher_id || e.teacher_email || ''),
          subject_label: String(e.subject_label || e.subject_name || '')
        };
      });
      saveLocal();
      renderAll();
      var ab = window.AcademicBackend;
      if (ab && typeof ab.saveTimetable === 'function' && typeof ab.isBackendEnabled === 'function' && ab.isBackendEnabled()) {
        ab.saveTimetable(state.academicYear || '2569', Number(m.term || 1), state.timetable, state.dutyBlocks || []).catch(function () {});
      }
    }
  };
  renderAll();
  syncStaffDirectory();
  syncFromBackend();
})();
