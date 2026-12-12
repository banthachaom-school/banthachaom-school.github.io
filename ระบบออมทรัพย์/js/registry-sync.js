(function (global) {
  'use strict';

  var DEFAULT_GRADES = ['อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];

  function normalizeSpace(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  }

  function stripThaiPrefix(name) {
    var s = normalizeSpace(name);
    // Strip common Thai student prefixes with or without trailing space/dots
    s = s.replace(/^(?:เด็กชาย|เด็กหญิง|ด\.?\s*ช\.?|ด\.?\s*ญ\.?|นางสาว|น\.?\s*ส\.?|นาย)\s*/i, '');
    return normalizeSpace(s);
  }

  function normalizeStudentNameKey(name) {
    return stripThaiPrefix(name).toLowerCase();
  }

  function formatRegistryDisplayName(row) {
    if (!row) return '';
    var prefix = normalizeSpace(row.prefix);
    var first = normalizeSpace(row.first_name);
    var last = normalizeSpace(row.last_name);
    var full = normalizeSpace((first ? first : '') + (last ? ' ' + last : ''));
    if (!full && row.name) return normalizeSpace(row.name);
    if (!prefix) return full;
    // Standard Thai formatting: no space after ด.ช./ด.ญ./นาย/นางสาว/เด็กชาย/เด็กหญิง before first name
    return prefix + full;
  }

  function isActiveStatus(status) {
    var st = normalizeSpace(status).toLowerCase();
    return st === '' || st === 'active' || st === 'กำลังศึกษา';
  }

  function formatStatusLabel(status) {
    var st = normalizeSpace(status).toLowerCase();
    if (st === 'transferred' || st === 'ย้ายออก') return 'ย้ายออก';
    if (st === 'graduated' || st === 'จบการศึกษา') return 'จบการศึกษา';
    if (st === 'withdrawn' || st === 'ลาออก') return 'ลาออก';
    if (st === 'inactive') return 'พ้นสภาพ';
    return status || 'พ้นสภาพ';
  }

  function normalizeRoll(val) {
    var s = String(val == null ? '' : val).trim();
    if (!s || s === '0') return '';
    return s.replace(/^0+/, '') || '';
  }

  /**
   * Computes a safe, previewable diff plan from Central Student Registry (Supabase)
   * to Savings Students (Google Sheets grouped by grade).
   *
   * Safety guarantees:
   * 1. Never recommends deleting a student with balance > 0 (placed in blockedWithBalance).
   * 2. Never recommends deleting students who exist only in Savings and not in Registry (unmatchedInSavings).
   * 3. Preserves bankAccount on every update.
   * 4. Normalizes Thai prefixes so "เด็กชายสมชาย ใจดี" matches "ด.ช.สมชาย ใจดี" without creating duplicates.
   */
  function computeRegistrySyncPlan(registryRows, savingsByGrade, allowedGrades) {
    var grades = Array.isArray(allowedGrades) && allowedGrades.length ? allowedGrades : DEFAULT_GRADES;
    var gradeSet = {};
    grades.forEach(function (g) { gradeSet[normalizeSpace(g)] = true; });

    var savByGradeKey = {};
    var savByKeyAnyGrade = {};
    var allSavings = [];

    grades.forEach(function (g) {
      var gKey = normalizeSpace(g);
      var list = (savingsByGrade && savingsByGrade[gKey] && Array.isArray(savingsByGrade[gKey].students))
        ? savingsByGrade[gKey].students
        : (Array.isArray(savingsByGrade && savingsByGrade[gKey]) ? savingsByGrade[gKey] : []);
      list.forEach(function (s) {
        if (!s || !s.name) return;
        var nk = normalizeStudentNameKey(s.name);
        if (!nk) return;
        var entry = {
          id: String(s.id || ''),
          name: normalizeSpace(s.name),
          grade: gKey,
          rollNo: normalizeRoll(s.rollNo),
          balance: Number(s.balance || 0),
          bankAccount: String(s.bankAccount || '').trim(),
          nameKey: nk
        };
        allSavings.push(entry);
        savByGradeKey[gKey + '::' + nk] = entry;
        if (!savByKeyAnyGrade[nk]) savByKeyAnyGrade[nk] = [];
        savByKeyAnyGrade[nk].push(entry);
      });
    });

    var matchedSavingsIds = {};
    var toAdd = [];
    var toUpdate = [];
    var toRemoveZero = [];
    var blockedWithBalance = [];
    var gradeMismatch = [];
    var alreadySyncedCount = 0;
    var skippedOtherGradeCount = 0;

    (Array.isArray(registryRows) ? registryRows : []).forEach(function (r) {
      if (!r) return;
      var grade = normalizeSpace(r.classroom || r.grade);
      var displayName = formatRegistryDisplayName(r);
      var nk = normalizeStudentNameKey(displayName);
      if (!nk) return;

      var active = isActiveStatus(r.status);
      var rollNo = normalizeRoll(r.student_no != null ? r.student_no : r.rollNo);
      var code = normalizeSpace(r.school_student_number || '');

      // Match in same grade first, then fallback across grades (e.g. if student changed room or transferred)
      var exact = grade ? savByGradeKey[grade + '::' + nk] : null;
      var anyMatches = savByKeyAnyGrade[nk] || [];
      var crossGradeMatch = !exact && anyMatches.length === 1 ? anyMatches[0] : null;

      if (!active) {
        var target = exact || crossGradeMatch;
        if (!target) return; // Already not in Savings -> nothing to do
        matchedSavingsIds[target.id] = true;
        var item = {
          studentId: target.id,
          name: target.name,
          registryName: displayName,
          grade: target.grade,
          rollNo: target.rollNo,
          balance: target.balance,
          status: formatStatusLabel(r.status),
          schoolStudentNumber: code
        };
        if (target.balance > 0) {
          blockedWithBalance.push(item);
        } else {
          toRemoveZero.push(item);
        }
        return;
      }

      // Active student in Central Registry
      if (!grade || !gradeSet[grade]) {
        skippedOtherGradeCount++;
        return;
      }

      if (exact) {
        matchedSavingsIds[exact.id] = true;
        var nameChanged = exact.name !== displayName;
        var rollChanged = Boolean(rollNo) && exact.rollNo !== rollNo;
        if (nameChanged || rollChanged) {
          toUpdate.push({
            studentId: exact.id,
            grade: grade,
            oldName: exact.name,
            newName: displayName,
            oldRollNo: exact.rollNo,
            newRollNo: rollNo || exact.rollNo,
            bankAccount: exact.bankAccount,
            balance: exact.balance,
            schoolStudentNumber: code
          });
        } else {
          alreadySyncedCount++;
        }
      } else if (crossGradeMatch) {
        matchedSavingsIds[crossGradeMatch.id] = true;
        gradeMismatch.push({
          studentId: crossGradeMatch.id,
          name: displayName,
          savingsGrade: crossGradeMatch.grade,
          registryGrade: grade,
          balance: crossGradeMatch.balance,
          schoolStudentNumber: code
        });
      } else {
        toAdd.push({
          grade: grade,
          name: displayName,
          rollNo: rollNo,
          schoolStudentNumber: code
        });
      }
    });

    var unmatchedInSavings = allSavings.filter(function (s) {
      return !matchedSavingsIds[s.id];
    });

    return {
      toAdd: toAdd,
      toUpdate: toUpdate,
      toRemoveZero: toRemoveZero,
      blockedWithBalance: blockedWithBalance,
      gradeMismatch: gradeMismatch,
      unmatchedInSavings: unmatchedInSavings,
      alreadySyncedCount: alreadySyncedCount,
      skippedOtherGradeCount: skippedOtherGradeCount
    };
  }

  var api = {
    DEFAULT_GRADES: DEFAULT_GRADES,
    stripThaiPrefix: stripThaiPrefix,
    normalizeStudentNameKey: normalizeStudentNameKey,
    formatRegistryDisplayName: formatRegistryDisplayName,
    isActiveStatus: isActiveStatus,
    formatStatusLabel: formatStatusLabel,
    computeRegistrySyncPlan: computeRegistrySyncPlan
  };

  global.SavingsRegistrySync = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
