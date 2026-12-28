/* ============================================================================
   Academic Student Registry Actions (Single-Student Edit/Transfer + Promotion)
   Strict CSP-safe (no inline handlers). Connects to AcademicBackend & AcademicAppBridge.
   ============================================================================ */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function injectEditButtons() {
    var tbody = global.document.getElementById('reg-tbody');
    if (!tbody) return;
    var rows = tbody.querySelectorAll('tr');
    rows.forEach(function (tr) {
      if (tr.querySelector('.reg-edit-cell')) return;
      var firstCell = tr.querySelector('td');
      if (!firstCell) return;
      var code = firstCell.textContent.trim();
      if (!/^[0-9]{1,24}$/.test(code)) {
        // Empty-state colspan row: expand colspan to 7
        if (firstCell.colSpan === 6) firstCell.colSpan = 7;
        return;
      }
      var td = global.document.createElement('td');
      td.className = 'reg-edit-cell';
      var btn = global.document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.style.padding = '5px 12px';
      btn.style.minHeight = '34px';
      btn.style.fontSize = '13px';
      btn.textContent = 'แก้ไข';
      btn.setAttribute('data-edit-student', code);
      td.appendChild(btn);
      tr.appendChild(td);
    });
  }

  function findStudent(code) {
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    if (!snap || !Array.isArray(snap.students)) return null;
    var yrSel = global.document.getElementById('reg-year');
    var yr = (yrSel && yrSel.value) || snap.academicYear || '2569';
    return snap.students.find(function (s) {
      return String(s.school_student_number) === String(code) && String(s.academic_year || yr) === String(yr);
    }) || snap.students.find(function (s) {
      return String(s.school_student_number) === String(code);
    }) || null;
  }

  function openEditModal(code) {
    var s = findStudent(code);
    if (!s) return;
    var modal = global.document.getElementById('reg-edit-modal');
    if (!modal) return;
    global.document.getElementById('edit-stu-code').value = s.school_student_number || '';
    global.document.getElementById('edit-stu-code-label').textContent = s.school_student_number || '';
    global.document.getElementById('edit-stu-prefix').value = s.prefix || 'ด.ช.';
    global.document.getElementById('edit-stu-first').value = s.first_name || '';
    global.document.getElementById('edit-stu-last').value = s.last_name || '';
    global.document.getElementById('edit-stu-room').value = s.classroom || 'ป.1';
    global.document.getElementById('edit-stu-no').value = s.student_no != null ? String(s.student_no) : '';
    global.document.getElementById('edit-stu-status').value = s.status || 'active';
    var err = global.document.getElementById('edit-stu-err');
    if (err) err.textContent = '';
    modal.hidden = false;
    global.document.getElementById('edit-stu-first').focus();
  }

  function closeModal(id) {
    var el = global.document.getElementById(id);
    if (el) el.hidden = true;
  }

  // ตรวจผลลัพธ์การเลื่อนชั้นให้ตรงกับ engine ที่ใช้งานจริง (RPC ออนไลน์รับเฉพาะ อ.1–อ.3, ป.1–ป.6 ไม่มีเลขทับ)
  function classifyPromotionRoom(room, backendStrict) {
    var r = String(room || '').trim();
    var m = backendStrict ? r.match(/^(อ|ป)\.(\d+)$/) : r.match(/^(อ|ป)\.(\d+)(\/\d+)?$/);
    if (!m) return { kind: 'skip', label: 'ข้าม (ต้องเป็น อ.1–อ.3 หรือ ป.1–ป.6)' };
    var lv = m[1], n = Number(m[2]), sec = (!backendStrict && m[3]) ? m[3] : '';
    if ((lv === 'อ' && (n < 1 || n > 3)) || (lv === 'ป' && (n < 1 || n > 6))) {
      return { kind: 'skip', label: 'ข้าม (ชั้นนอกเกณฑ์)' };
    }
    if (lv === 'ป' && n === 6) return { kind: 'graduate', label: 'จบการศึกษา' };
    if (lv === 'อ' && n === 3) return { kind: 'promote', label: 'ป.1' + sec };
    return { kind: 'promote', label: lv + '.' + (n + 1) + sec };
  }

  function openPromoteModal() {
    var modal = global.document.getElementById('reg-promote-modal');
    var yrSel = global.document.getElementById('reg-year');
    var snap = global.AcademicAppBridge ? global.AcademicAppBridge.getSnapshot() : null;
    if (!modal || !snap) return;
    var ab = global.AcademicBackend;
    var backendStrict = !!(ab && typeof ab.isBackendEnabled === 'function' && ab.isBackendEnabled());
    var fromYear = String((yrSel && yrSel.value) || snap.academicYear || '2569');
    var toYear = String(Number(fromYear) + 1);
    var allStu = snap.students || [];
    var active = allStu.filter(function (s) {
      return String(s.academic_year || fromYear) === fromYear && s.status === 'active';
    });
    var existingTarget = allStu.filter(function (s) {
      return String(s.academic_year || '') === toYear;
    }).length;
    var moveUp = 0, p6 = 0, skipped = 0;
    var byRoom = Object.create(null);
    active.forEach(function (s) {
      var r = String(s.classroom || 'ไม่ระบุ').trim();
      byRoom[r] = (byRoom[r] || 0) + 1;
      var info = classifyPromotionRoom(r, backendStrict);
      if (info.kind === 'graduate') p6++;
      else if (info.kind === 'promote') moveUp++;
      else skipped++;
    });

    var roomLines = Object.keys(byRoom).sort(function (a, b) {
      return a.localeCompare(b, 'th', { numeric: true });
    }).map(function (r) {
      var info = classifyPromotionRoom(r, backendStrict);
      var bg = info.kind === 'skip' ? 'rgba(200,100,59,0.16)' : 'rgba(94,140,58,0.12)';
      return '<span style="display:inline-block;margin:2px 6px 2px 0;padding:2px 8px;border-radius:999px;background:' + bg + ';font-size:12.5px;">' +
        esc(r) + ' → ' + esc(info.label) + ' (' + byRoom[r] + ')</span>';
    }).join('');

    var warnHtml = '';
    if (!active.length) {
      warnHtml = '<div style="margin-top:8px;color:#b44123;font-weight:600;">⚠️ ไม่พบนักเรียนสถานะกำลังศึกษาในปีการศึกษา ' + esc(fromYear) + '</div>';
    } else {
      if (skipped > 0) {
        warnHtml += '<div style="margin-top:8px;padding:6px 10px;border-radius:10px;background:rgba(200,100,59,0.15);color:#9c3519;font-weight:600;">⚠️ มีนักเรียน ' + skipped + ' คนที่ชื่อห้องไม่ตรงรูปแบบ (เช่น มี /ทับ) จะถูกข้าม — กรุณาแก้ชื่อห้องเป็น อ.1–อ.3 หรือ ป.1–ป.6 ก่อนเลื่อนชั้น</div>';
      }
      if (existingTarget > 0) {
        warnHtml += '<div style="margin-top:8px;padding:6px 10px;border-radius:10px;background:rgba(227,178,60,0.2);color:#7c5206;font-weight:600;">⚠️ ปีการศึกษา ' + esc(toYear) + ' มีข้อมูลอยู่แล้ว ' + existingTarget + ' คน — ตรวจสอบก่อนเลื่อนชั้นเพื่อป้องกันข้อมูลซ้ำ</div>';
      }
    }

    global.document.getElementById('promote-from-year').value = fromYear;
    global.document.getElementById('promote-to-year').value = toYear;
    global.document.getElementById('promote-summary').innerHTML =
      'เลื่อนชั้นจากปีการศึกษา <strong>' + esc(fromYear) + '</strong> → <strong>' + esc(toYear) + '</strong><br>' +
      '• นักเรียนเลื่อนชั้นขึ้นปีใหม่: <strong>' + moveUp + '</strong> คน (คงรหัสนักเรียนเดิมและเก็บประวัติปี ' + esc(fromYear) + ' ไว้)<br>' +
      '• นักเรียน ป.6 เปลี่ยนสถานะเป็น "จบการศึกษา": <strong>' + p6 + '</strong> คน (ปิดลิงก์ออมทรัพย์ผู้ปกครองอัตโนมัติ)' +
      (roomLines ? '<div style="margin-top:8px;">' + roomLines + '</div>' : '') +
      warnHtml;
    var confirmBtn = global.document.getElementById('btn-confirm-promote');
    if (confirmBtn) confirmBtn.disabled = (moveUp + p6) === 0;
    var err = global.document.getElementById('promote-err');
    if (err) err.textContent = '';
    modal.hidden = false;
  }

  function wire() {
    injectEditButtons();
    global.addEventListener('academic:statechange', injectEditButtons);

    var tbody = global.document.getElementById('reg-tbody');
    if (tbody) {
      tbody.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-edit-student]') : null;
        if (btn) openEditModal(btn.getAttribute('data-edit-student'));
      });
    }

    var btnProm = global.document.getElementById('btn-open-promote');
    if (btnProm) btnProm.addEventListener('click', openPromoteModal);

    var closeBtns = global.document.querySelectorAll('[data-reg-close]');
    closeBtns.forEach(function (b) {
      b.addEventListener('click', function () { closeModal(b.getAttribute('data-reg-close')); });
    });

    var editForm = global.document.getElementById('reg-edit-form');
    if (editForm) {
      editForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        var err = global.document.getElementById('edit-stu-err');
        var saveBtn = editForm.querySelector('button[type="submit"]');
        var yrSel = global.document.getElementById('reg-year');
        var payload = {
          school_student_number: global.document.getElementById('edit-stu-code').value.trim(),
          academic_year: (yrSel && yrSel.value) || '2569',
          prefix: global.document.getElementById('edit-stu-prefix').value.trim(),
          first_name: global.document.getElementById('edit-stu-first').value.trim(),
          last_name: global.document.getElementById('edit-stu-last').value.trim(),
          classroom: global.document.getElementById('edit-stu-room').value.trim(),
          student_no: global.document.getElementById('edit-stu-no').value.trim(),
          status: global.document.getElementById('edit-stu-status').value
        };
        if (!payload.first_name || !payload.last_name) {
          if (err) err.textContent = 'กรุณากรอกชื่อและนามสกุลให้ครบถ้วน';
          return;
        }
        if (saveBtn) saveBtn.disabled = true;
        if (err) err.textContent = '';
        try {
          var ab = global.AcademicBackend;
          if (ab && typeof ab.isBackendEnabled === 'function' && ab.isBackendEnabled() && typeof ab.updateStudent === 'function') {
            await ab.updateStudent(payload);
          }
          if (global.AcademicAppBridge) global.AcademicAppBridge.updateStudentLocal(payload);
          closeModal('reg-edit-modal');
        } catch (ex) {
          if (err) err.textContent = 'บันทึกไม่สำเร็จ: ' + (ex && ex.message ? ex.message : 'กรุณาตรวจสอบสิทธิ์ผู้ดูแล (AAL2) แล้วลองใหม่');
        } finally {
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }

    var promBtn = global.document.getElementById('btn-confirm-promote');
    if (promBtn) {
      promBtn.addEventListener('click', async function () {
        var fromYear = global.document.getElementById('promote-from-year').value;
        var toYear = global.document.getElementById('promote-to-year').value;
        var err = global.document.getElementById('promote-err');
        promBtn.disabled = true;
        if (err) err.textContent = '';
        try {
          var ab = global.AcademicBackend;
          var res;
          if (ab && typeof ab.isBackendEnabled === 'function' && ab.isBackendEnabled() && typeof ab.promoteStudents === 'function') {
            res = await ab.promoteStudents(fromYear, toYear);
          } else if (global.AcademicAppBridge) {
            res = global.AcademicAppBridge.promoteLocal(fromYear, toYear);
          }
          var yrSel = global.document.getElementById('reg-year');
          if (yrSel) {
            if (!Array.from(yrSel.options).some(function (o) { return o.value === toYear; })) {
              var opt = global.document.createElement('option');
              opt.value = toYear;
              opt.textContent = 'ปีการศึกษา ' + toYear;
              yrSel.appendChild(opt);
            }
            yrSel.value = toYear;
            yrSel.dispatchEvent(new Event('change'));
          }
          closeModal('reg-promote-modal');
          var msg = global.document.getElementById('acad-chaom-msg');
          var summaryText = res ? ('เลื่อนชั้นปี ' + fromYear + ' → ' + toYear + ' เรียบร้อย! (เลื่อนชั้น ' + (res.promoted_count || 0) + ' คน, ป.6 จบ ' + (res.graduated_count || 0) + ' คน)') : '';
          if (msg && summaryText) msg.textContent = summaryText;
          if (summaryText && typeof global.schoolToast === 'function') global.schoolToast(summaryText, 'ok');
        } catch (ex) {
          if (err) err.textContent = 'เลื่อนชั้นไม่สำเร็จ: ' + (ex && ex.message ? ex.message : 'กรุณาตรวจสอบสิทธิ์ผู้ดูแล (AAL2)');
        } finally {
          promBtn.disabled = false;
        }
      });
    }
  }

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', wire);
    } else {
      wire();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
