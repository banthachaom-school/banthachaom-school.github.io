(function(global) {
  'use strict';

  function isBackendEnabled() {
    try {
      return !!((global.ACADEMIC_BACKEND_ENABLED === true ||
        global.document?.documentElement?.dataset?.academicBackend === 'enabled') &&
        global.SchoolAuth &&
        typeof global.SchoolAuth.callRpc === 'function');
    } catch (_) {
      return false;
    }
  }

  function hasActiveSession() {
    if (!global.SchoolAuth || typeof global.SchoolAuth.getSession !== 'function') {
      return Promise.resolve(false);
    }
    return global.SchoolAuth.getSession().then(function(s) { return !!(s && s.access_token); }).catch(function() { return false; });
  }

  function mapLeaveTypeToPdpa(leaveType) {
    var s = String(leaveType || '').trim();
    if (/ไปราชการ|ศึกษา|อบรม/.test(s)) return 'ไปราชการ';
    return 'ลา';
  }

  function loadStudents(academicYear) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_student_list', {
      p_academic_year: String(academicYear || '2569'),
      p_include_inactive: true
    }, 'api');
  }

  function importStudentsBatch(academicYear, rows, markMissingStatus) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    // SQL 34 scopes p_mark_missing_status strictly to classrooms present in p_rows (F2/F3).
    return global.SchoolAuth.callRpc('academic_student_import_batch', {
      p_academic_year: String(academicYear || '2569'),
      p_rows: rows || [],
      p_mark_missing_status: markMissingStatus || null
    }, 'api');
  }

  function updateStudent(payload) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_student_update', {
      p_school_student_number: String(payload.school_student_number || ''),
      p_academic_year: String(payload.academic_year || '2569'),
      p_prefix: payload.prefix != null ? String(payload.prefix) : null,
      p_first_name: payload.first_name != null ? String(payload.first_name) : null,
      p_last_name: payload.last_name != null ? String(payload.last_name) : null,
      p_level_group: payload.level_group != null ? String(payload.level_group) : null,
      p_classroom: payload.classroom != null ? String(payload.classroom) : null,
      p_student_no: payload.student_no != null && payload.student_no !== '' ? Number(payload.student_no) : null,
      p_status: payload.status != null ? String(payload.status) : null
    }, 'api');
  }

  function promoteStudents(fromYear, toYear) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_students_promote', {
      p_from_year: String(fromYear || '2569'),
      p_to_year: String(toYear || '2570')
    }, 'api');
  }

  function loadTimetable(academicYear, term) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_timetable_get', {
      p_academic_year: String(academicYear || '2569'),
      p_term: Number(term || 1)
    }, 'api');
  }

  function saveTimetable(academicYear, term, timetable, dutyBlocks) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_timetable_replace', {
      p_academic_year: String(academicYear || '2569'),
      p_term: Number(term || 1),
      p_timetable: timetable || [],
      p_duty_blocks: dutyBlocks || []
    }, 'api');
  }

  function loadSubstitutePlan(planDate) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_substitute_plan_get', {
      p_plan_date: String(planDate || '')
    }, 'api');
  }

  function saveSubstitutePlan(planDate, academicYear, term, status, slots) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('academic_substitute_plan_save', {
      p_plan_date: String(planDate || ''),
      p_academic_year: String(academicYear || '2569'),
      p_term: Number(term || 1),
      p_status: status === 'published' ? 'published' : 'draft',
      p_slots: slots || []
    }, 'api');
  }

  // Read-only leave fetch from attendance system; strips detailed reason (PDPA broad category only)
  function fetchApprovedLeavesForDate(planDate, teachers) {
    if (!isBackendEnabled()) return Promise.resolve(null);
    return global.SchoolAuth.callRpc('attendance_admin_leaves', { p_limit: 500 }).then(function(rows) {
      var list = Array.isArray(rows) ? rows : [];
      var teacherByName = Object.create(null);
      (teachers || []).forEach(function(t) {
        var norm = String(t.name || '').trim().replace(/\s+/g, ' ');
        if (norm) teacherByName[norm] = t.id;
      });
      var matched = [];
      var unmatched = [];
      list.forEach(function(lv) {
        if (!lv || lv.status !== 'approved') return;
        if (!lv.start_date || !lv.end_date) return;
        if (lv.start_date > planDate || lv.end_date < planDate) return;
        var empName = String((lv.employees && lv.employees.name) || '').trim().replace(/\s+/g, ' ');
        var tid = teacherByName[empName] || '';
        if (!tid) {
          if (empName) unmatched.push(empName);
          return;
        }
        matched.push({
          teacher_id: tid,
          absence_source: 'attendance_sync',
          absence_category: mapLeaveTypeToPdpa(lv.leave_type)
        });
      });
      return { matched: matched, unmatched: unmatched };
    });
  }

  global.AcademicBackend = Object.freeze({
    isBackendEnabled: isBackendEnabled,
    hasActiveSession: hasActiveSession,
    mapLeaveTypeToPdpa: mapLeaveTypeToPdpa,
    loadStudents: loadStudents,
    importStudentsBatch: importStudentsBatch,
    updateStudent: updateStudent,
    promoteStudents: promoteStudents,
    loadTimetable: loadTimetable,
    saveTimetable: saveTimetable,
    loadSubstitutePlan: loadSubstitutePlan,
    saveSubstitutePlan: saveSubstitutePlan,
    fetchApprovedLeavesForDate: fetchApprovedLeavesForDate
  });
})(typeof window !== 'undefined' ? window : globalThis);
