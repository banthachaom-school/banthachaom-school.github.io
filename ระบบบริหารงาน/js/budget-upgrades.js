/* ============================================================================
   Ban Tha Cha-om Finance & Procurement Upgrades (js/budget-upgrades.js)
   1. Health Check Analyzer & Actionable Banner (unassigned, over-budget, >=85%, untouched)
   3. Document Readiness Evaluator + Quick Bundle Trigger
   4. Executive Committed vs Real Available Budget Summary + 1-Click CSV/Print Export
   5. Responsive Mobile Card View (<= 640px) for Procurement items
   ============================================================================ */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtMoney(n) {
    var v = Number(n || 0);
    if (!Number.isFinite(v)) v = 0;
    return v.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function computeHealthIssues(projects, procItems) {
    var projs = Array.isArray(projects) ? projects : [];
    var items = Array.isArray(procItems) ? procItems : [];

    var unassignedPending = items.filter(function (i) {
      return i.withdraw_status !== 'เบิกแล้ว' && !i.project_id;
    });
    var staleWithdrawNo = items.filter(function (i) {
      return i.withdraw_status !== 'เบิกแล้ว' && String(i.withdraw_no || '').trim() !== '';
    });

    var spentByProj = {};
    items.forEach(function (i) {
      if (!i.project_id) return;
      spentByProj[i.project_id] = (spentByProj[i.project_id] || 0) + Number(i.amount || 0);
    });

    var overBudget = [];
    var nearFull = [];
    var untouched = [];

    projs.forEach(function (p) {
      var budget = Number(p.budget_amount || 0);
      var spent = spentByProj[p.id] || 0;
      if (budget > 0 && spent > budget) {
        overBudget.push({ id: p.id, name: p.name, budget: budget, spent: spent, overBy: spent - budget });
      } else if (budget > 0 && spent / budget >= 0.85) {
        nearFull.push({ id: p.id, name: p.name, budget: budget, spent: spent, pct: Math.round((spent / budget) * 100) });
      } else if (budget > 0 && spent === 0) {
        untouched.push({ id: p.id, name: p.name, budget: budget });
      }
    });

    var totalAlerts = unassignedPending.length + staleWithdrawNo.length + overBudget.length + nearFull.length;
    return {
      ok: totalAlerts === 0,
      totalAlerts: totalAlerts,
      unassignedPending: unassignedPending,
      staleWithdrawNo: staleWithdrawNo,
      overBudget: overBudget,
      nearFull: nearFull,
      untouched: untouched
    };
  }

  function computeExecutiveSummary(projects, procItems) {
    var projs = Array.isArray(projects) ? projects : [];
    var items = Array.isArray(procItems) ? procItems : [];

    var totalBudget = projs.reduce(function (s, p) { return s + Number(p.budget_amount || 0); }, 0);
    var paidTotal = 0;
    var committedTotal = 0;
    var bySource = {};

    items.forEach(function (i) {
      var amt = Number(i.amount || 0);
      var src = String(i.budget_source || '').trim() || 'ไม่ระบุแหล่งงบ';
      if (!bySource[src]) bySource[src] = { source: src, paid: 0, pending: 0, count: 0 };
      bySource[src].count++;
      if (i.withdraw_status === 'เบิกแล้ว') {
        paidTotal += amt;
        bySource[src].paid += amt;
      } else {
        committedTotal += amt;
        bySource[src].pending += amt;
      }
    });

    var realAvailable = totalBudget - paidTotal - committedTotal;
    var paidPct = totalBudget > 0 ? Math.min(100, (paidTotal / totalBudget) * 100) : 0;
    var committedPct = totalBudget > 0 ? Math.min(100 - paidPct, (committedTotal / totalBudget) * 100) : 0;
    var utilizationPct = totalBudget > 0 ? ((paidTotal + committedTotal) / totalBudget) * 100 : 0;

    var sources = Object.keys(bySource).map(function (k) { return bySource[k]; })
      .sort(function (a, b) { return (b.paid + b.pending) - (a.paid + a.pending); });

    return {
      totalBudget: totalBudget,
      paidTotal: paidTotal,
      committedTotal: committedTotal,
      realAvailable: realAvailable,
      paidPct: Number(paidPct.toFixed(1)),
      committedPct: Number(committedPct.toFixed(1)),
      utilizationPct: Number(utilizationPct.toFixed(1)),
      sources: sources
    };
  }

  function evaluateDocReadiness(item) {
    var missing = [];
    if (!item || !item.project_id) missing.push('โครงการ');
    if (!item || !item.report_date) missing.push('วันที่รายงาน');
    if (!item || !String(item.person || '').trim()) missing.push('ผู้รับผิดชอบ');
    if (!item || !String(item.budget_source || '').trim()) missing.push('แหล่งงบ');
    if (!item || !(Number(item.amount) > 0)) missing.push('วงเงิน');
    var total = 5;
    var score = total - missing.length;
    return {
      ready: missing.length === 0,
      score: score,
      total: total,
      missing: missing,
      label: missing.length === 0 ? 'ข้อมูลครบพร้อมทำเอกสาร' : ('ขาด: ' + missing.slice(0, 2).join(', '))
    };
  }

  function buildExecutiveCsv(yearLabel, projects, procItems) {
    var projs = Array.isArray(projects) ? projects : [];
    var items = Array.isArray(procItems) ? procItems : [];
    var sum = computeExecutiveSummary(projs, items);
    var lines = [
      ['สรุปงบประมาณและพัสดุผู้บริหาร', 'ปีงบประมาณ ' + String(yearLabel || '')],
      ['งบประมาณรวมทุกโครงการ', sum.totalBudget.toFixed(2)],
      ['เบิกจ่ายจริงแล้ว', sum.paidTotal.toFixed(2)],
      ['รอเบิก (ผูกพันแล้ว)', sum.committedTotal.toFixed(2)],
      ['คงเหลือใช้ได้จริง', sum.realAvailable.toFixed(2)],
      ['อัตราการใช้จ่ายรวม (%)', sum.utilizationPct.toFixed(1) + '%'],
      [],
      ['โครงการ', 'ผู้รับผิดชอบ', 'งบประมาณ', 'เบิกแล้ว', 'รอเบิก', 'คงเหลือใช้ได้จริง']
    ];
    projs.forEach(function (p) {
      var rel = items.filter(function (i) { return i.project_id === p.id; });
      var paid = rel.filter(function (i) { return i.withdraw_status === 'เบิกแล้ว'; }).reduce(function (a, i) { return a + Number(i.amount || 0); }, 0);
      var pend = rel.filter(function (i) { return i.withdraw_status !== 'เบิกแล้ว'; }).reduce(function (a, i) { return a + Number(i.amount || 0); }, 0);
      var bud = Number(p.budget_amount || 0);
      lines.push([p.name || '', p.teacher_name || '', bud.toFixed(2), paid.toFixed(2), pend.toFixed(2), (bud - paid - pend).toFixed(2)]);
    });
    return '\uFEFF' + lines.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  function renderHealthBannerInto(el, projects, procItems) {
    if (!el) return;
    var h = computeHealthIssues(projects, procItems);
    if (h.ok && h.untouched.length === 0) {
      el.innerHTML = '<div class="bu-health bu-health-ok"><strong>✓ ตรวจสุขภาพข้อมูลพัสดุ–การเงินแล้ว:</strong> ไม่มีรายการรอเบิกค้างโครงการ และไม่มีโครงการเบิกเกินวงเงิน</div>';
      return;
    }
    var rows = [];
    h.unassignedPending.forEach(function (i) {
      rows.push(
        '<div class="bu-health-row">' +
          '<span><strong>รอเบิกยังไม่มีโครงการ:</strong> จ.' + esc(i.seq) + ' ' + esc(i.title) + ' (' + fmtMoney(i.amount) + ' บ.)</span>' +
          '<button type="button" class="bu-fix-btn" data-bu-edit="' + esc(i.id) + '">ใส่โครงการ</button>' +
        '</div>'
      );
    });
    h.staleWithdrawNo.forEach(function (i) {
      rows.push(
        '<div class="bu-health-row">' +
          '<span><strong>พบเลขใบเบิกค้างในรายการยังไม่เบิก:</strong> จ.' + esc(i.seq) + ' ' + esc(i.title) + '</span>' +
          '<span class="bu-chip bu-chip-warn">ควรตรวจสอบ</span>' +
        '</div>'
      );
    });
    h.overBudget.forEach(function (p) {
      rows.push(
        '<div class="bu-health-row">' +
          '<span><strong>โครงการเบิกเกินงบ:</strong> ' + esc(p.name) + ' (เกิน ' + fmtMoney(p.overBy) + ' บ.)</span>' +
          '<span class="bu-chip bu-chip-danger">เกินงบ</span>' +
        '</div>'
      );
    });
    h.nearFull.forEach(function (p) {
      rows.push(
        '<div class="bu-health-row">' +
          '<span><strong>ใกล้เต็มวงเงิน (' + p.pct + '%):</strong> ' + esc(p.name) + ' (เหลือ ' + fmtMoney(p.budget - p.spent) + ' บ.)</span>' +
          '<span class="bu-chip bu-chip-warn">≥ 85%</span>' +
        '</div>'
      );
    });
    if (h.untouched.length > 0) {
      rows.push(
        '<div class="bu-health-row">' +
          '<span><strong>โครงการที่ยังไม่เริ่มเบิกจ่าย:</strong> ' + h.untouched.length + ' โครงการ (งบรวม ' +
          fmtMoney(h.untouched.reduce(function (s, p) { return s + p.budget; }, 0)) + ' บ.)</span>' +
          '<span class="bu-chip bu-chip-muted">ติดตามสิ้นปีงบ</span>' +
        '</div>'
      );
    }
    el.innerHTML =
      '<div class="bu-health ' + (h.overBudget.length || h.unassignedPending.length ? 'bu-health-warn' : 'bu-health-info') + '">' +
        '<div class="bu-health-head"><strong>🩺 แจ้งเตือนสุขภาพข้อมูลพัสดุ–การเงิน</strong><span>' + (h.totalAlerts ? (h.totalAlerts + ' จุดควรตรวจ') : 'ติดตามความคืบหน้า') + '</span></div>' +
        '<div class="bu-health-list">' + rows.join('') + '</div>' +
      '</div>';

    el.querySelectorAll('[data-bu-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (typeof global.editProc === 'function') global.editProc(btn.getAttribute('data-bu-edit'));
      });
    });
  }

  function renderExecutiveSummaryInto(el, yearLabel, projects, procItems) {
    if (!el) return;
    var s = computeExecutiveSummary(projects, procItems);
    var srcChips = s.sources.slice(0, 6).map(function (src) {
      return '<div class="bu-src-item"><strong>' + esc(src.source) + '</strong><span>เบิกแล้ว ' + fmtMoney(src.paid) + ' · รอเบิก ' + fmtMoney(src.pending) + ' บ.</span></div>';
    }).join('');

    el.innerHTML =
      '<div class="bu-exec-card">' +
        '<div class="bu-exec-head">' +
          '<div><strong>📊 สรุปงบประมาณสำหรับผู้บริหาร (ปีงบ ' + esc(yearLabel || '—') + ')</strong>' +
          '<div class="bu-exec-sub">หักทั้งยอดเบิกจ่ายจริงและยอดรอเบิก (Committed) เพื่อดูเงินคงเหลือใช้ได้จริง</div></div>' +
          '<div class="bu-exec-actions">' +
            '<button type="button" class="bu-btn" id="bu-export-exec-csv">📥 ส่งออก CSV ผู้บริหาร</button>' +
            '<button type="button" class="bu-btn bu-btn-primary" id="bu-print-exec">🖨️ พิมพ์สรุป</button>' +
          '</div>' +
        '</div>' +
        '<div class="bu-exec-grid">' +
          '<div class="bu-kpi"><span>งบประมาณรวม</span><strong>' + fmtMoney(s.totalBudget) + '</strong></div>' +
          '<div class="bu-kpi"><span>เบิกจ่ายจริงแล้ว</span><strong style="color:var(--up)">' + fmtMoney(s.paidTotal) + '</strong></div>' +
          '<div class="bu-kpi"><span>รอเบิก (ผูกพัน)</span><strong style="color:var(--arc)">' + fmtMoney(s.committedTotal) + '</strong></div>' +
          '<div class="bu-kpi"><span>คงเหลือใช้ได้จริง</span><strong style="color:' + (s.realAvailable < 0 ? 'var(--signal)' : 'var(--ink)') + '">' + fmtMoney(s.realAvailable) + '</strong></div>' +
        '</div>' +
        '<div class="bu-bar-wrap" aria-label="สัดส่วนการใช้งบประมาณ ' + s.utilizationPct + '%">' +
          '<div class="bu-bar-paid" style="width:' + s.paidPct + '%"></div>' +
          '<div class="bu-bar-pend" style="width:' + s.committedPct + '%"></div>' +
        '</div>' +
        '<div class="bu-bar-legend"><span>● เบิกแล้ว ' + s.paidPct + '%</span><span>● รอเบิก ' + s.committedPct + '%</span><span>รวมใช้/ผูกพัน ' + s.utilizationPct + '%</span></div>' +
        (srcChips ? '<div class="bu-src-grid">' + srcChips + '</div>' : '') +
      '</div>';

    var csvBtn = el.querySelector('#bu-export-exec-csv');
    if (csvBtn) {
      csvBtn.addEventListener('click', function () {
        var csv = buildExecutiveCsv(yearLabel, projects, procItems);
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = global.document.createElement('a');
        a.href = url;
        a.download = 'executive-budget-summary-' + String(yearLabel || 'latest') + '.csv';
        global.document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      });
    }
    var printBtn = el.querySelector('#bu-print-exec');
    if (printBtn) printBtn.addEventListener('click', function () { global.print(); });
  }

  // ---- Pending Withdraw Selection Basket (for Finance Handoff) ----
  var basketSelectedIds = new Set();
  var basketYearId = null;
  var basketCollapsed = false;

  function syncPendingYear(yearId, procItems) {
    var yr = yearId == null ? '' : String(yearId);
    if (basketYearId !== null && basketYearId !== yr) {
      basketSelectedIds.clear();
    }
    basketYearId = yr;
    if (Array.isArray(procItems)) {
      var validUnpaid = new Set();
      procItems.forEach(function (i) {
        if (i && i.withdraw_status !== 'เบิกแล้ว') validUnpaid.add(String(i.id));
      });
      Array.from(basketSelectedIds).forEach(function (id) {
        if (!validUnpaid.has(id)) basketSelectedIds.delete(id);
      });
    }
  }

  function isPendingSelected(id) {
    return basketSelectedIds.has(String(id));
  }

  function togglePendingSelect(id, checked) {
    var key = String(id);
    if (checked) basketSelectedIds.add(key);
    else basketSelectedIds.delete(key);
  }

  function selectAllPending(items) {
    (items || []).forEach(function (i) {
      if (i && i.withdraw_status !== 'เบิกแล้ว') basketSelectedIds.add(String(i.id));
    });
  }

  function clearPendingSelection() {
    basketSelectedIds.clear();
  }

  function computeWithdrawBasket(procItems, selectedIds) {
    var idSet = selectedIds instanceof Set
      ? selectedIds
      : new Set(Array.isArray(selectedIds) ? selectedIds.map(String) : []);
    var picked = (Array.isArray(procItems) ? procItems : []).filter(function (i) {
      return i && i.withdraw_status !== 'เบิกแล้ว' && idSet.has(String(i.id));
    });
    var totalAmount = 0;
    var bySourceMap = {};
    var missingProjectCount = 0;
    var missingSourceCount = 0;

    picked.forEach(function (i) {
      var amt = Number(i.amount || 0);
      totalAmount += amt;
      var rawSrc = String(i.budget_source || '').trim();
      var src = rawSrc || 'ยังไม่ระบุแหล่งงบ';
      if (!rawSrc) missingSourceCount++;
      if (!i.project_id) missingProjectCount++;
      if (!bySourceMap[src]) bySourceMap[src] = { source: src, amount: 0, count: 0, missing: !rawSrc };
      bySourceMap[src].amount += amt;
      bySourceMap[src].count++;
    });

    var bySource = Object.keys(bySourceMap).map(function (k) { return bySourceMap[k]; })
      .sort(function (a, b) { return b.amount - a.amount; });

    return {
      items: picked,
      count: picked.length,
      totalAmount: totalAmount,
      bySource: bySource,
      missingProjectCount: missingProjectCount,
      missingSourceCount: missingSourceCount,
      readyCount: picked.length - missingProjectCount
    };
  }

  function buildWithdrawLineText(yearLabel, basket) {
    var b = basket || { items: [], count: 0, totalAmount: 0, bySource: [], missingProjectCount: 0 };
    var todayStr = '';
    try {
      todayStr = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
    } catch (_) {
      todayStr = '';
    }
    var lines = [
      '📋 สรุปรายการรอเบิกส่งการเงิน — โรงเรียนบ้านท่าชะอม',
      'ปีงบประมาณ ' + String(yearLabel || '—') + (todayStr ? (' · วันที่ ' + todayStr) : ''),
      'รวมทั้งหมด ' + b.count + ' รายการ · ยอดรวม ' + fmtMoney(b.totalAmount) + ' บาท',
      ''
    ];
    if (b.bySource.length) {
      lines.push('💰 แยกตามแหล่งงบประมาณ:');
      b.bySource.forEach(function (s) {
        lines.push('• ' + s.source + ' (' + s.count + ' รายการ): ' + fmtMoney(s.amount) + ' บาท');
      });
      lines.push('');
    }
    lines.push('📦 รายละเอียดรายการ:');
    b.items.forEach(function (i, idx) {
      var proj = (i.projects && i.projects.name) || '⚠ ยังไม่ผูกโครงการ';
      var src = String(i.budget_source || '').trim() || 'ยังไม่ระบุแหล่งงบ';
      lines.push(
        (idx + 1) + '. [จ.' + (i.seq || '-') + ' ' + (i.type || '') + '] ' + (i.title || '') +
        ' — ' + fmtMoney(i.amount) + ' บ. (' + src + ' | โครงการ: ' + proj +
        (i.person ? ' | ผู้รับผิดชอบ: ' + i.person : '') + ')'
      );
    });
    if (b.missingProjectCount > 0) {
      lines.push('');
      lines.push('⚠ หมายเหตุ: มี ' + b.missingProjectCount + ' รายการที่ยังไม่ผูกโครงการ (ต้องผูกโครงการก่อนเบิกจ่าย)');
    }
    return lines.join('\n');
  }

  function printWithdrawSlip(yearLabel, basket) {
    var slipEl = global.document && global.document.getElementById('bu-print-slip');
    if (!slipEl || !basket || !basket.count) return;
    var todayStr = '';
    try {
      todayStr = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    } catch (_) {}

    var srcRows = basket.bySource.map(function (s) {
      return '<tr><td>' + esc(s.source) + '</td><td style="text-align:center">' + s.count + '</td><td style="text-align:right;font-weight:700">' + fmtMoney(s.amount) + '</td></tr>';
    }).join('');

    var itemRows = basket.items.map(function (i, idx) {
      var proj = (i.projects && i.projects.name) || 'ยังไม่ผูกโครงการ';
      var src = String(i.budget_source || '').trim() || 'ยังไม่ระบุแหล่งงบ';
      return '<tr>' +
        '<td style="text-align:center">' + (idx + 1) + '</td>' +
        '<td style="text-align:center">จ.' + esc(i.seq) + '</td>' +
        '<td>' + esc(i.type) + '</td>' +
        '<td><strong>' + esc(i.title) + '</strong><div style="font-size:11px;color:#444">โครงการ: ' + esc(proj) + '</div></td>' +
        '<td>' + esc(src) + '</td>' +
        '<td>' + esc(i.person || '—') + '</td>' +
        '<td style="text-align:right;font-weight:700">' + fmtMoney(i.amount) + '</td>' +
      '</tr>';
    }).join('');

    slipEl.innerHTML =
      '<div class="bu-slip-doc">' +
        '<div class="bu-slip-head">' +
          '<h2>ใบสรุปรายการพัสดุรอเบิกส่งฝ่ายการเงิน</h2>' +
          '<div>โรงเรียนบ้านท่าชะอม · ปีงบประมาณ ' + esc(yearLabel || '—') + (todayStr ? (' · พิมพ์เมื่อ ' + esc(todayStr)) : '') + '</div>' +
        '</div>' +
        '<table class="bu-slip-table">' +
          '<thead><tr><th>ที่</th><th>ลำดับ</th><th>ประเภท</th><th>รายการ / โครงการ</th><th>แหล่งงบ</th><th>ผู้รับผิดชอบ</th><th style="text-align:right">วงเงิน (บาท)</th></tr></thead>' +
          '<tbody>' + itemRows + '</tbody>' +
          '<tfoot><tr><td colspan="6" style="text-align:right;font-weight:700">รวมทั้งสิ้น (' + basket.count + ' รายการ)</td><td style="text-align:right;font-weight:700">' + fmtMoney(basket.totalAmount) + '</td></tr></tfoot>' +
        '</table>' +
        '<h3 class="bu-slip-sub">สรุปยอดแยกตามแหล่งงบประมาณ</h3>' +
        '<table class="bu-slip-table bu-slip-src-table">' +
          '<thead><tr><th>แหล่งงบประมาณ</th><th style="text-align:center">จำนวน (รายการ)</th><th style="text-align:right">ยอดรวม (บาท)</th></tr></thead>' +
          '<tbody>' + srcRows + '</tbody>' +
        '</table>' +
        '<div class="bu-slip-signs">' +
          '<div><div class="bu-sign-line"></div><div>ลงชื่อ ....................................................</div><div>เจ้าหน้าที่พัสดุ (ผู้ส่งเรื่องเบิก)</div></div>' +
          '<div><div class="bu-sign-line"></div><div>ลงชื่อ ....................................................</div><div>เจ้าหน้าที่การเงิน (ผู้รับเรื่องเบิก)</div></div>' +
        '</div>' +
      '</div>';

    global.document.body.classList.add('bu-printing-slip');
    var cleanup = function () {
      global.document.body.classList.remove('bu-printing-slip');
      global.removeEventListener('afterprint', cleanup);
    };
    global.addEventListener('afterprint', cleanup);
    global.print();
    setTimeout(cleanup, 1500);
  }

  function renderWithdrawBasketInto(el, yearLabel, allProcItems, filteredRows, opts) {
    if (!el) return;
    var options = opts || {};
    var onChange = typeof options.onChange === 'function' ? options.onChange : function () {};
    var canEditProc = Boolean(options.canEditProc);
    var canWithdrawFn = typeof options.canWithdraw === 'function' ? options.canWithdraw : function () { return false; };

    var allUnpaid = (allProcItems || []).filter(function (i) { return i && i.withdraw_status !== 'เบิกแล้ว'; });
    var filteredUnpaid = (filteredRows || []).filter(function (i) { return i && i.withdraw_status !== 'เบิกแล้ว'; });
    var basket = computeWithdrawBasket(allProcItems, basketSelectedIds);

    if (!allUnpaid.length) {
      el.innerHTML = '';
      return;
    }

    var allUnpaidSum = allUnpaid.reduce(function (s, i) { return s + Number(i.amount || 0); }, 0);

    var barHtml =
      '<div class="bu-basket-bar">' +
        '<div class="bu-basket-bar-info">' +
          '<strong>🧾 ส่งเบิกให้การเงิน:</strong> ' +
          '<span>รอเบิกทั้งหมด ' + allUnpaid.length + ' รายการ (' + fmtMoney(allUnpaidSum) + ' บ.)</span>' +
          (basket.count ? (' · <strong class="bu-basket-picked">เลือกแล้ว ' + basket.count + ' รายการ</strong>') : '') +
        '</div>' +
        '<div class="bu-basket-bar-actions">' +
          '<button type="button" class="bu-btn bu-btn-primary" id="bu-select-all-pending">☑ เลือกที่รอเบิก' + (filteredUnpaid.length !== allUnpaid.length ? ('ตามตัวกรอง (' + filteredUnpaid.length + ')') : ('ทั้งหมด (' + allUnpaid.length + ')')) + '</button>' +
          (basket.count ? '<button type="button" class="bu-btn" id="bu-clear-pending">ล้างที่เลือก</button>' : '') +
        '</div>' +
      '</div>';

    var cardHtml = '';
    if (basket.count > 0) {
      var srcChips = basket.bySource.map(function (s) {
        return '<div class="bu-src-item' + (s.missing ? ' bu-src-warn' : '') + '">' +
          '<strong>' + (s.missing ? '⚠ ' : '') + esc(s.source) + '</strong>' +
          '<span>' + s.count + ' รายการ · ' + fmtMoney(s.amount) + ' บ.</span>' +
        '</div>';
      }).join('');

      var itemRows = basket.items.map(function (i) {
        var projName = (i.projects && i.projects.name) || '';
        var srcName = String(i.budget_source || '').trim() || 'ยังไม่ระบุแหล่งงบ';
        var canPay = Boolean(i.project_id) && canWithdrawFn(i);
        var actBtn = !i.project_id
          ? (canEditProc
            ? '<button type="button" class="bu-mini-btn bu-mini-warn" data-bu-basket-edit="' + esc(i.id) + '">⚠ ใส่โครงการ</button>'
            : '<span class="bu-chip bu-chip-warn">⚠ ยังไม่ผูกโครงการ</span>')
          : (canPay
            ? '<button type="button" class="bu-mini-btn bu-mini-pay" data-bu-basket-pay="' + esc(i.id) + '">💰 เบิกจ่าย</button>'
            : '<span class="bu-chip bu-chip-muted">รอการเงินเบิก</span>');
        return '<div class="bu-basket-item">' +
          '<div class="bu-basket-item-main">' +
            '<div class="bu-basket-item-top">' +
              '<span class="bu-seq">จ.' + esc(i.seq) + '</span>' +
              '<span class="badge ' + (i.type === 'จัดซื้อ' ? 'b-buy' : 'b-hire') + '">' + esc(i.type) + '</span>' +
              '<strong class="bu-basket-item-title">' + esc(i.title) + '</strong>' +
            '</div>' +
            '<div class="bu-basket-item-meta">' +
              '<span>📁 ' + esc(projName || 'ยังไม่ผูกโครงการ') + '</span>' +
              '<span>💳 ' + esc(srcName) + '</span>' +
              (i.person ? ('<span>👤 ' + esc(i.person) + '</span>') : '') +
            '</div>' +
          '</div>' +
          '<div class="bu-basket-item-right">' +
            '<strong class="bu-basket-item-amt">' + fmtMoney(i.amount) + ' บ.</strong>' +
            '<div class="bu-basket-item-btns">' +
              actBtn +
              '<button type="button" class="bu-mini-rm" data-bu-basket-rm="' + esc(i.id) + '" aria-label="เอาออกจากชุดเบิก" title="เอาออก">✕</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');

      cardHtml =
        '<section class="bu-basket-card" aria-label="การ์ดสรุปยอดส่งเบิกให้การเงิน">' +
          '<div class="bu-basket-head">' +
            '<div>' +
              '<div class="bu-basket-eyebrow">📋 การ์ดสรุปยอดส่งเบิกให้การเงิน (' + basket.count + ' รายการ)</div>' +
              '<div class="bu-basket-total">' + fmtMoney(basket.totalAmount) + ' <span>บาท</span></div>' +
            '</div>' +
            '<div class="bu-basket-head-actions">' +
              '<button type="button" class="bu-btn" id="bu-basket-toggle-body">' + (basketCollapsed ? '▼ แสดงรายการ' : '▲ ย่อรายการ') + '</button>' +
              '<button type="button" class="bu-btn" id="bu-basket-copy-line">📋 คัดลอกส่ง LINE</button>' +
              '<button type="button" class="bu-btn bu-btn-primary" id="bu-basket-print-slip">🖨️ พิมพ์ใบสรุป A4</button>' +
            '</div>' +
          '</div>' +
          '<div id="bu-basket-copy-msg" role="status" aria-live="polite" class="bu-basket-msg"></div>' +
          (basket.missingProjectCount > 0
            ? '<div class="bu-basket-warn-strip">⚠ มี ' + basket.missingProjectCount + ' รายการที่ยังไม่ผูกโครงการ — กรุณาผูกโครงการก่อนกดเบิกจ่าย</div>'
            : '') +
          '<div class="bu-src-grid">' + srcChips + '</div>' +
          '<div class="bu-basket-list"' + (basketCollapsed ? ' hidden' : '') + '>' + itemRows + '</div>' +
        '</section>';
    }

    el.innerHTML = barHtml + cardHtml;

    var selAllBtn = el.querySelector('#bu-select-all-pending');
    if (selAllBtn) {
      selAllBtn.addEventListener('click', function () {
        selectAllPending(filteredUnpaid.length ? filteredUnpaid : allUnpaid);
        basketCollapsed = false;
        onChange();
      });
    }
    var clearBtn = el.querySelector('#bu-clear-pending');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        clearPendingSelection();
        onChange();
      });
    }
    var toggleBtn = el.querySelector('#bu-basket-toggle-body');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        basketCollapsed = !basketCollapsed;
        onChange();
      });
    }
    var copyBtn = el.querySelector('#bu-basket-copy-line');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var text = buildWithdrawLineText(yearLabel, basket);
        var msg = el.querySelector('#bu-basket-copy-msg');
        if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
          global.navigator.clipboard.writeText(text).then(function () {
            if (msg) msg.textContent = '✅ คัดลอกสรุปส่ง LINE การเงินเรียบร้อยแล้ว';
          }).catch(function () {
            if (msg) msg.textContent = 'คัดลอกอัตโนมัติไม่ได้ กรุณาลองกดอีกครั้ง';
          });
        } else if (msg) {
          msg.textContent = 'เบราว์เซอร์ไม่รองรับการคัดลอกอัตโนมัติ';
        }
      });
    }
    var printBtn = el.querySelector('#bu-basket-print-slip');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        printWithdrawSlip(yearLabel, basket);
      });
    }
    el.querySelectorAll('[data-bu-basket-rm]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        togglePendingSelect(btn.getAttribute('data-bu-basket-rm'), false);
        onChange();
      });
    });
    el.querySelectorAll('[data-bu-basket-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (typeof global.editProc === 'function') global.editProc(btn.getAttribute('data-bu-basket-edit'));
      });
    });
    el.querySelectorAll('[data-bu-basket-pay]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-bu-basket-pay');
        var item = basket.items.find(function (x) { return String(x.id) === String(id); });
        if (item && typeof global.toggleStatus === 'function') {
          global.toggleStatus(item.id, item.withdraw_status);
        }
      });
    });
  }

  function renderProcurementMobileCards(container, pageRows, onSelectToggle) {
    if (!container) return;
    if (!pageRows || !pageRows.length) {
      container.innerHTML = '<div class="no-data">ไม่พบรายการพัสดุ</div>';
      return;
    }
    container.innerHTML = pageRows.map(function (i) {
      var isDone = i.withdraw_status === 'เบิกแล้ว';
      var doc = evaluateDocReadiness(i);
      var checked = !isDone && isPendingSelected(i.id);
      return '<article class="bu-mob-card' + (checked ? ' bu-mob-card-picked' : '') + '">' +
        '<div class="bu-mob-top">' +
          '<div class="bu-mob-tags">' +
            (!isDone
              ? '<label class="bu-mob-chk"><input type="checkbox" data-bu-pick="' + esc(i.id) + '"' + (checked ? ' checked' : '') + ' aria-label="เลือกส่งเบิก จ.' + esc(i.seq) + '"><span>ส่งเบิก</span></label>'
              : '') +
            '<span class="bu-seq">จ.' + esc(i.seq) + '</span><span class="badge ' + (i.type === 'จัดซื้อ' ? 'b-buy' : 'b-hire') + '">' + esc(i.type) + '</span>' +
          '</div>' +
          '<button type="button" class="st-btn ' + (isDone ? 'st-done' : 'st-pend') + '" data-bu-act="toggle" data-id="' + esc(i.id) + '"><span class="st-dot ' + (isDone ? 'sd-done' : 'sd-pend') + '"></span>' + (isDone ? 'เบิกแล้ว' : 'รอเบิก') + '</button>' +
        '</div>' +
        '<h4 class="bu-mob-title">' + esc(i.title) + '</h4>' +
        '<div class="bu-mob-meta">' +
          '<span>📁 ' + esc((i.projects && i.projects.name) || 'ยังไม่ผูกโครงการ') + '</span>' +
          '<span>👤 ' + esc(i.person || '—') + ' · ' + esc(i.budget_source || '—') + '</span>' +
        '</div>' +
        '<div class="bu-mob-mid">' +
          '<span class="bu-doc-pill ' + (doc.ready ? 'bu-doc-ok' : 'bu-doc-warn') + '">' + (doc.ready ? '✓ ' : '⚠ ') + esc(doc.label) + '</span>' +
          '<strong class="bu-mob-amt">' + fmtMoney(i.amount) + ' บ.</strong>' +
        '</div>' +
        '<div class="bu-mob-actions">' +
          '<button type="button" class="bu-mob-btn admin-only" data-bu-act="edit" data-id="' + esc(i.id) + '">✏️ แก้ไข</button>' +
          '<button type="button" class="bu-mob-btn bu-mob-btn-doc admin-only" data-bu-act="detail" data-id="' + esc(i.id) + '">📄 เอกสาร</button>' +
          '<button type="button" class="bu-mob-btn bu-mob-btn-del admin-only" data-bu-act="delete" data-id="' + esc(i.id) + '">🗑️ ลบ</button>' +
        '</div>' +
      '</article>';
    }).join('');

    container.querySelectorAll('[data-bu-pick]').forEach(function (chk) {
      chk.addEventListener('change', function () {
        togglePendingSelect(chk.getAttribute('data-bu-pick'), chk.checked);
        if (typeof onSelectToggle === 'function') onSelectToggle();
      });
    });

    container.querySelectorAll('[data-bu-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var act = btn.getAttribute('data-bu-act');
        var item = (pageRows || []).find(function (x) { return String(x.id) === String(id); });
        if (!item) return;
        if (act === 'toggle' && typeof global.toggleStatus === 'function') global.toggleStatus(item.id, item.withdraw_status);
        if (act === 'edit' && typeof global.editProc === 'function') global.editProc(item.id);
        if (act === 'delete' && typeof global.askDel === 'function') global.askDel('proc', item.id, item.title);
        if (act === 'detail' && typeof global.openDetailForm === 'function') global.openDetailForm(item.id);
      });
    });
  }

  var api = {
    computeHealthIssues: computeHealthIssues,
    computeExecutiveSummary: computeExecutiveSummary,
    evaluateDocReadiness: evaluateDocReadiness,
    buildExecutiveCsv: buildExecutiveCsv,
    computeWithdrawBasket: computeWithdrawBasket,
    buildWithdrawLineText: buildWithdrawLineText,
    syncPendingYear: syncPendingYear,
    isPendingSelected: isPendingSelected,
    togglePendingSelect: togglePendingSelect,
    selectAllPending: selectAllPending,
    clearPendingSelection: clearPendingSelection,
    renderHealthBannerInto: renderHealthBannerInto,
    renderExecutiveSummaryInto: renderExecutiveSummaryInto,
    renderWithdrawBasketInto: renderWithdrawBasketInto,
    renderProcurementMobileCards: renderProcurementMobileCards
  };

  global.BudgetUpgrades = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
