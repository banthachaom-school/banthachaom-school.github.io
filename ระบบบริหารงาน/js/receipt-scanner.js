(function (global) {
  'use strict';

  var THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

  function thaiDigitsToArabic(str) {
    return String(str == null ? '' : str).replace(/[๐-๙]/g, function (ch) {
      var idx = THAI_DIGITS.indexOf(ch);
      return idx >= 0 ? String(idx) : ch;
    });
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function parseNumber(val) {
    if (typeof val === 'number') return isFinite(val) ? val : 0;
    var s = thaiDigitsToArabic(val).replace(/,/g, '').replace(/[^\d.-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function normalizeVendorText(str) {
    return thaiDigitsToArabic(String(str || ''))
      .toLowerCase()
      .replace(/(?:ห้างหุ้นส่วนจำกัด|หจก\.?|บริษัท|จำกัด|บจก\.?|ร้าน|คุณ|นาย|นางสาว|นาง)/g, '')
      .replace(/[\s.,\-_()]/g, '');
  }

  /**
   * Matches an OCR-extracted vendor name / tax ID against VENDORS_LIST.
   * Priority: exact 13-digit tax_id match -> normalized substring match.
   */
  function matchVendorFromList(vendorName, taxId, vendorsList) {
    var list = Array.isArray(vendorsList) ? vendorsList : [];
    if (!list.length) return null;
    var cleanTax = thaiDigitsToArabic(String(taxId || '')).replace(/\D/g, '');
    if (cleanTax.length >= 10) {
      var byTax = list.find(function (v) {
        return v && thaiDigitsToArabic(String(v.tax_id || '')).replace(/\D/g, '') === cleanTax;
      });
      if (byTax) return byTax;
    }
    var target = normalizeVendorText(vendorName);
    if (!target || target.length < 2) return null;
    var exact = list.find(function (v) { return v && normalizeVendorText(v.name) === target; });
    if (exact) return exact;
    return list.find(function (v) {
      if (!v || !v.name) return false;
      var norm = normalizeVendorText(v.name);
      return norm.length >= 2 && (norm.indexOf(target) >= 0 || target.indexOf(norm) >= 0);
    }) || null;
  }

  /**
   * Normalizes a parsed OCR result object (from Gemini Edge Function or local text parser)
   * into a consistent structure ready for the editable preview table.
   */
  function normalizeParsedReceipt(raw) {
    var r = raw && typeof raw === 'object' ? raw : {};
    var items = Array.isArray(r.items) ? r.items.map(function (it) {
      var qty = Math.max(0, parseNumber(it && it.quantity) || 1);
      var unitPrice = Math.max(0, parseNumber(it && it.unit_price));
      var amount = Math.max(0, parseNumber(it && it.amount));
      if (!unitPrice && amount && qty > 0) unitPrice = round2(amount / qty);
      if (!amount && unitPrice && qty > 0) amount = round2(unitPrice * qty);
      return {
        description: String((it && it.description) || '').trim(),
        quantity: qty,
        unit: String((it && it.unit) || 'ชิ้น').trim() || 'ชิ้น',
        unit_price: round2(unitPrice),
        amount: round2(amount)
      };
    }).filter(function (it) { return it.description || it.amount > 0; }) : [];

    var itemsSum = round2(items.reduce(function (s, it) { return s + it.amount; }, 0));
    var totalAmount = round2(parseNumber(r.total_amount) || itemsSum);
    var discountAmount = round2(Math.max(0, parseNumber(r.discount_amount)));
    var hasVat = Boolean(r.has_vat);
    var vatMode = r.vat_mode === 'exclusive' ? 'exclusive' : 'inclusive';

    var receiptDate = String(r.receipt_date || '').trim();
    // Normalize BE year YYYY-MM-DD (e.g. 2569-12-17 -> 2026-12-17)
    var dm = receiptDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dm) {
      var yr = Number(dm[1]);
      if (yr >= 2400) receiptDate = (yr - 543) + '-' + dm[2] + '-' + dm[3];
    } else {
      receiptDate = '';
    }

    var suggestedTitle = String(r.suggested_title || '').trim();
    if (!suggestedTitle && items.length) {
      suggestedTitle = items.length === 1
        ? items[0].description
        : (items[0].description + ' และอื่นๆ (' + items.length + ' รายการ)');
    }

    return {
      vendor_name: String(r.vendor_name || '').trim(),
      vendor_tax_id: thaiDigitsToArabic(String(r.vendor_tax_id || '')).replace(/\D/g, '').slice(0, 13),
      receipt_date: receiptDate,
      receipt_book: thaiDigitsToArabic(String(r.receipt_book || '')).trim(),
      receipt_no: thaiDigitsToArabic(String(r.receipt_no || '')).trim(),
      has_vat: hasVat,
      vat_mode: vatMode,
      total_amount: totalAmount,
      discount_amount: discountAmount,
      suggested_title: suggestedTitle,
      items: items,
      items_sum: itemsSum
    };
  }

  /**
   * Local zero-API parser for pasted text from quotations, Excel, LINE, or digital PDFs.
   * Supports tab-separated lines (e.g. from Excel) or free-form Thai lines like:
   *   "1. กระดาษ A4 5 รีม 120 600" or "ปากกาไวท์บอร์ด 10 ด้าม x 25 = 250"
   */
  function parseReceiptText(text) {
    var clean = thaiDigitsToArabic(String(text || '')).replace(/\r\n?/g, '\n');
    var lines = clean.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var items = [];
    var vendorName = '';
    var taxId = '';
    var receiptNo = '';
    var receiptBook = '';
    var hasVat = /(?:vat|ภาษีมูลค่าเพิ่ม|ใบกำกับภาษี)/i.test(clean);
    var totalFromText = 0;

    lines.forEach(function (line) {
      if (!taxId) {
        var tm = line.match(/(?:เลขประจำตัวผู้เสียภาษี|tax\s*id|เลขที่ผู้เสียภาษี)[^\d]*(\d{13})/i);
        if (tm) taxId = tm[1];
      }
      if (!receiptNo) {
        var nm = line.match(/(?:เลขที่ใบเสร็จ|เลขที่|no\.?)\s*[:：]?\s*([A-Za-z0-9\/\-]{2,30})/i);
        if (nm) receiptNo = nm[1];
      }
      if (!receiptBook) {
        var bm = line.match(/เล่มที่\s*[:：]?\s*([A-Za-z0-9\/\-]{1,20})/i);
        if (bm) receiptBook = bm[1];
      }
      if (!vendorName && /^(?:ร้าน|บริษัท|หจก\.?|ห้างหุ้นส่วน)/.test(line)) {
        vendorName = line.replace(/\s+เลขประจำตัว.*$/, '').trim();
        return;
      }
      if (/^(?:รวมทั้งสิ้น|รวมสุทธิ|ยอดสุทธิ|ยอดรวม|grand\s*total|total)/i.test(line)) {
        var totM = line.match(/([0-9,]+\.\d{1,2}|[0-9,]+)\s*(?:บาท)?$/);
        if (totM) totalFromText = parseNumber(totM[1]);
        return;
      }

      // 1) Tab-separated row (Excel / Google Sheets copy-paste)
      if (line.indexOf('\t') >= 0) {
        var cols = line.split('\t').map(function (c) { return c.trim(); }).filter(Boolean);
        // Drop leading sequence number
        if (cols.length >= 4 && /^\d+\.?$/.test(cols[0])) cols.shift();
        if (cols.length >= 3) {
          var nums = cols.map(function (c) { return /^[0-9,]+(?:\.\d+)?$/.test(c) ? parseNumber(c) : null; });
          var desc = cols[0];
          var unit = 'ชิ้น';
          var qty = 1, unitPrice = 0, amount = 0;
          if (cols.length >= 5 && nums[1] !== null && nums[3] !== null) {
            qty = nums[1]; unit = cols[2]; unitPrice = nums[3]; amount = nums[4] != null ? nums[4] : round2(qty * unitPrice);
          } else if (cols.length >= 4 && nums[2] !== null && nums[3] !== null) {
            unit = cols[1]; qty = nums[2]; unitPrice = nums[3]; amount = round2(qty * unitPrice);
          } else if (nums[cols.length - 1] !== null) {
            amount = nums[cols.length - 1];
            if (cols.length >= 4 && nums[cols.length - 2] !== null) {
              unitPrice = nums[cols.length - 2];
              qty = nums[cols.length - 3] != null ? nums[cols.length - 3] : (unitPrice > 0 ? round2(amount / unitPrice) : 1);
            } else {
              unitPrice = amount;
            }
          }
          if (desc && amount > 0 && !/^(?:รายการ|รายละเอียด|description)$/i.test(desc)) {
            items.push({ description: desc, quantity: qty || 1, unit: unit, unit_price: round2(unitPrice), amount: round2(amount) });
            return;
          }
        }
      }

      // 2) Free-form line: "1. กระดาษ A4 5 รีม 120 600" or "กระดาษ A4 5 รีม x 120 = 600"
      var stripped = line.replace(/^\d+[.)]\s*/, '');
      var mFull = stripped.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+([^\d\s×x*=]+)\s*[×x*]?\s*([0-9,]+(?:\.\d+)?)\s*(?:=|\s)\s*([0-9,]+(?:\.\d+)?)\s*(?:บาท)?$/i);
      if (mFull) {
        items.push({
          description: mFull[1].trim(),
          quantity: parseNumber(mFull[2]),
          unit: mFull[3].trim(),
          unit_price: parseNumber(mFull[4]),
          amount: parseNumber(mFull[5])
        });
        return;
      }
      var mSimple = stripped.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+([^\d\s×x*=]+)\s+([0-9,]+(?:\.\d+)?)\s*(?:บาท)?$/);
      if (mSimple) {
        var q = parseNumber(mSimple[2]);
        var amt = parseNumber(mSimple[4]);
        items.push({
          description: mSimple[1].trim(),
          quantity: q || 1,
          unit: mSimple[3].trim(),
          unit_price: q > 0 ? round2(amt / q) : amt,
          amount: amt
        });
        return;
      }
      var mTailPrice = stripped.match(/^(.{2,}?)\s+([0-9,]+\.\d{2}|[0-9,]{2,})\s*(?:บาท)?$/);
      if (mTailPrice && !/^(?:วันที่|เลขที่|รวม|ภาษี|ส่วนลด|โทร)/.test(stripped)) {
        var p = parseNumber(mTailPrice[2]);
        if (p > 0) {
          items.push({ description: mTailPrice[1].trim(), quantity: 1, unit: 'รายการ', unit_price: p, amount: p });
        }
      }
    });

    return normalizeParsedReceipt({
      vendor_name: vendorName,
      vendor_tax_id: taxId,
      receipt_book: receiptBook,
      receipt_no: receiptNo,
      has_vat: hasVat,
      vat_mode: 'inclusive',
      total_amount: totalFromText || undefined,
      items: items
    });
  }

  // =====================================================================
  //  BROWSER UI CONTROLLER (strict-CSP safe — called from events.js)
  // =====================================================================
  var _scanTarget = 'detail'; // 'detail' (procDetailOverlay) | 'new_proc' (procOverlay)
  var _scanResult = null;
  var _scanBusy = false;

  function setStatus(msg, isErr) {
    var el = document.getElementById('rs-status');
    if (!el) return;
    if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = '';
    el.style.background = isErr ? '#fee2e2' : 'rgba(94,140,58,0.12)';
    el.style.color = isErr ? '#991b1b' : 'var(--ink)';
    el.textContent = msg;
  }

  function openReceiptScanner(target) {
    _scanTarget = target === 'new_proc' ? 'new_proc' : 'detail';
    _scanResult = null;
    _scanBusy = false;
    setStatus('');
    var prevWrap = document.getElementById('rs-preview-wrap');
    if (prevWrap) prevWrap.style.display = 'none';
    var imgBox = document.getElementById('rs-thumb-wrap');
    if (imgBox) imgBox.style.display = 'none';
    var pasteEl = document.getElementById('rs-paste-text');
    if (pasteEl) pasteEl.value = '';
    var applyBtn = document.getElementById('rs-apply-btn');
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.textContent = _scanTarget === 'new_proc'
        ? '✅ นำเข้าฟอร์มเพิ่มรายการพัสดุ'
        : '✅ นำเข้าตารางรายการย่อย & ข้อมูลร้าน';
    }
    var modeRow = document.getElementById('rs-import-mode-row');
    if (modeRow) modeRow.style.display = _scanTarget === 'detail' ? '' : 'none';
    var ov = document.getElementById('receiptScanOverlay');
    if (ov) ov.classList.add('open');
  }

  function closeReceiptScanner() {
    var ov = document.getElementById('receiptScanOverlay');
    if (ov) ov.classList.remove('open');
  }

  function compressImageToBase64(file, maxDim, quality) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('อ่านไฟล์รูปภาพไม่สำเร็จ')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ')); };
        img.onload = function () {
          var w = img.width, h = img.height;
          var limit = maxDim || 1600;
          if (w > limit || h > limit) {
            if (w >= h) { h = Math.round(h * limit / w); w = limit; }
            else { w = Math.round(w * limit / h); h = limit; }
          }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var dataUrl = canvas.toDataURL('image/jpeg', quality || 0.82);
          resolve({
            dataUrl: dataUrl,
            base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
            mimeType: 'image/jpeg'
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readFileAsBase64(file) {
    return new Promise(function (resolve, reject) {
      var rd = new FileReader();
      rd.onerror = function () { reject(new Error('อ่านไฟล์ไม่สำเร็จ')); };
      rd.onload = function () {
        var res = String(rd.result || '');
        resolve({
          dataUrl: res,
          base64: res.slice(res.indexOf(',') + 1),
          mimeType: file.type || 'application/pdf'
        });
      };
      rd.readAsDataURL(file);
    });
  }

  async function callReceiptOcrEdgeFunction(base64, mimeType) {
    if (!global.SchoolAuth || typeof global.SchoolAuth.requireSession !== 'function') {
      throw new Error('กรุณาเข้าสู่ระบบบัญชีโรงเรียน (Google) ก่อนใช้ AI สแกนใบเสร็จ');
    }
    var session;
    try {
      session = await global.SchoolAuth.requireSession();
    } catch (e) {
      throw new Error('กรุณาเข้าสู่ระบบบัญชีโรงเรียน (Google) ที่หน้าหลักก่อนใช้งาน AI สแกนใบเสร็จ');
    }
    if (!session || !session.access_token) {
      throw new Error('กรุณาเข้าสู่ระบบบัญชีโรงเรียน (Google) ที่หน้าหลักก่อนใช้งาน AI สแกนใบเสร็จ');
    }
    var supaUrl = global.SchoolAuth.projectUrl || 'https://cgwtgqyllalaogdgyxlo.supabase.co';
    var anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNnd3RncXlsbGFsYW9nZGd5eGxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyMDc2MDYsImV4cCI6MjA5NTc4MzYwNn0.hDZPSLM8SVsTDwjpT3-yAhxgBc6b1sX3Tay_HRfyf78';
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 45000) : null;
    try {
      var res = await fetch(supaUrl + '/functions/v1/budget-receipt-ocr', {
        method: 'POST',
        signal: controller ? controller.signal : undefined,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + session.access_token,
          'apikey': anonKey
        },
        body: JSON.stringify({ fileBase64: base64, mimeType: mimeType })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        throw new Error(data.error || ('บริการ AI สแกนใบเสร็จตอบกลับผิดพลาด (HTTP ' + res.status + ')'));
      }
      return data.receipt;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('การสแกนใช้เวลานานเกินกำหนด กรุณาลองถ่ายรูปให้ชัดขึ้นหรือใช้โหมดวางข้อความด้านล่าง');
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function handleReceiptFileInput(inputEl) {
    if (_scanBusy || !inputEl || !inputEl.files || !inputEl.files[0]) return;
    var file = inputEl.files[0];
    inputEl.value = '';
    var isImg = /^image\//i.test(file.type) || /\.(png|jpe?g|webp|heic)$/i.test(file.name);
    var maxBytes = isImg ? (15 * 1024 * 1024) : (10 * 1024 * 1024);
    if (file.size > maxBytes) {
      setStatus('ไฟล์ใหญ่เกิน ' + (isImg ? '15' : '10') + ' MB กรุณาเลือกไฟล์ที่เล็กลงครับ', true);
      return;
    }
    _scanBusy = true;
    setStatus('⏳ กำลังเตรียมไฟล์และส่งให้ AI อ่านใบเสร็จ...');
    try {
      var payload = isImg
        ? await compressImageToBase64(file, 1600, 0.82)
        : await readFileAsBase64(file);

      var thumbWrap = document.getElementById('rs-thumb-wrap');
      var thumbImg = document.getElementById('rs-thumb');
      if (thumbWrap && thumbImg) {
        if (isImg) {
          thumbImg.src = payload.dataUrl;
          thumbWrap.style.display = '';
        } else {
          thumbWrap.style.display = 'none';
        }
      }

      var rawReceipt = await callReceiptOcrEdgeFunction(payload.base64, payload.mimeType);
      _scanResult = normalizeParsedReceipt(rawReceipt);
      renderScanPreview();
      setStatus('✅ อ่านใบเสร็จเรียบร้อย (' + _scanResult.items.length + ' รายการ) — ตรวจสอบและแก้ไขก่อนกดนำเข้าครับ');
    } catch (err) {
      setStatus('⚠️ ' + (err && err.message ? err.message : 'สแกนใบเสร็จไม่สำเร็จ') + ' (สามารถก๊อปข้อความรายการมาวางในช่องด้านล่างแทนได้ทันที)', true);
    } finally {
      _scanBusy = false;
    }
  }

  function runLocalTextReceiptParse() {
    var ta = document.getElementById('rs-paste-text');
    var txt = ta ? ta.value.trim() : '';
    if (!txt) {
      setStatus('กรุณาวางข้อความรายการสินค้า (เช่น ก๊อปจาก Excel / ใบเสนอราคา / LINE) ก่อนครับ', true);
      return;
    }
    _scanResult = parseReceiptText(txt);
    renderScanPreview();
    setStatus('✅ แกะรายการจากข้อความได้ ' + _scanResult.items.length + ' รายการ — ตรวจแก้แล้วกดนำเข้าได้เลยครับ');
  }

  function renderScanPreview() {
    if (!_scanResult) return;
    var wrap = document.getElementById('rs-preview-wrap');
    if (wrap) wrap.style.display = '';

    var vName = document.getElementById('rs-vendor-name');
    var vMatch = document.getElementById('rs-vendor-match');
    var rDate = document.getElementById('rs-date');
    var rBook = document.getElementById('rs-book');
    var rNo = document.getElementById('rs-no');
    var rVat = document.getElementById('rs-vat');
    var rTotal = document.getElementById('rs-total');
    var rTitle = document.getElementById('rs-title');

    if (vName) vName.value = _scanResult.vendor_name || '';
    if (rDate) rDate.value = _scanResult.receipt_date || '';
    if (rBook) rBook.value = _scanResult.receipt_book || '';
    if (rNo)   rNo.value   = _scanResult.receipt_no || '';
    if (rVat)  rVat.value  = !_scanResult.has_vat ? 'none' : (_scanResult.vat_mode === 'exclusive' ? 'exclusive' : 'inclusive');
    if (rTotal) rTotal.value = _scanResult.total_amount || 0;
    if (rTitle) rTitle.value = _scanResult.suggested_title || '';

    if (vMatch) {
      var vendors = typeof global.getProcurementVendors === 'function' ? global.getProcurementVendors() : (global.VENDORS_LIST || []);
      var matched = matchVendorFromList(_scanResult.vendor_name, _scanResult.vendor_tax_id, vendors);
      if (matched) {
        vMatch.textContent = '✅ จับคู่ร้านค้าในระบบ: ' + matched.name;
        vMatch.style.color = 'var(--up, #245229)';
      } else if (_scanResult.vendor_name) {
        vMatch.textContent = 'ℹ️ ยังไม่พบร้าน "' + _scanResult.vendor_name + '" ในทะเบียนร้านค้า (เพิ่มร้านในแท็บจัดการข้อมูลภายหลังได้)';
        vMatch.style.color = 'var(--slate)';
      } else {
        vMatch.textContent = '';
      }
    }

    renderScanItemsList();
    var applyBtn = document.getElementById('rs-apply-btn');
    if (applyBtn) applyBtn.disabled = false;
  }

  function renderScanItemsList() {
    var box = document.getElementById('rs-items-list');
    if (!box || !_scanResult) return;
    if (!_scanResult.items.length) {
      box.innerHTML = '<div style="padding:12px;text-align:center;color:var(--muted);font-size:13px">ยังไม่มีรายการ — กด "+ เพิ่มแถว" ด้านล่างได้เลย</div>';
    } else {
      box.innerHTML = _scanResult.items.map(function (it, idx) {
        return '<div class="rs-item-card">' +
          '<div class="rs-item-top">' +
            '<input class="fc rs-inp-desc" type="text" value="' + escAttr(it.description) + '" placeholder="ชื่อสินค้า/รายการ" data-rs-field="description" data-rs-idx="' + idx + '">' +
            '<button type="button" class="act-btn del" data-ui-click="removeScanItemRow" data-ui-arg="' + idx + '" title="ลบแถว">🗑️</button>' +
          '</div>' +
          '<div class="rs-item-nums">' +
            '<label>จำนวน<input class="fc" type="number" step="any" min="0" value="' + escAttr(it.quantity) + '" data-rs-field="quantity" data-rs-idx="' + idx + '"></label>' +
            '<label>หน่วย<input class="fc" type="text" value="' + escAttr(it.unit) + '" data-rs-field="unit" data-rs-idx="' + idx + '"></label>' +
            '<label>ราคา/หน่วย<input class="fc" type="number" step="any" min="0" value="' + escAttr(it.unit_price) + '" data-rs-field="unit_price" data-rs-idx="' + idx + '"></label>' +
            '<label>รวม<input class="fc" type="number" step="any" min="0" value="' + escAttr(it.amount) + '" data-rs-field="amount" data-rs-idx="' + idx + '"></label>' +
          '</div>' +
        '</div>';
      }).join('');
      box.querySelectorAll('[data-rs-field]').forEach(function (inp) {
        inp.addEventListener('input', function () {
          var i = Number(inp.dataset.rsIdx);
          var f = inp.dataset.rsField;
          var row = _scanResult && _scanResult.items[i];
          if (!row) return;
          if (f === 'description' || f === 'unit') {
            row[f] = inp.value;
          } else {
            row[f] = Math.max(0, parseFloat(inp.value) || 0);
            if (f === 'quantity' || f === 'unit_price') {
              row.amount = round2(row.quantity * row.unit_price);
              var amtEl = box.querySelector('[data-rs-field="amount"][data-rs-idx="' + i + '"]');
              if (amtEl) amtEl.value = row.amount;
            }
          }
          updateScanDiffBanner();
        });
      });
    }
    updateScanDiffBanner();
  }

  function updateScanDiffBanner() {
    var el = document.getElementById('rs-diff-banner');
    if (!el || !_scanResult) return;
    var sum = round2(_scanResult.items.reduce(function (s, it) { return s + (Number(it.amount) || 0); }, 0));
    var billTotal = round2(parseFloat(document.getElementById('rs-total')?.value) || 0);
    var diff = round2(billTotal - sum);
    var discNote = _scanResult.discount_amount > 0
      ? (' (พบส่วนลดท้ายบิล ' + _scanResult.discount_amount.toFixed(2) + ' บ.)')
      : '';
    if (billTotal > 0 && Math.abs(diff) > 0.01) {
      el.style.display = '';
      el.innerHTML = '<span>⚠️ ผลรวมรายการ (<b>' + sum.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + '</b>) ต่างจากยอดสุทธิในบิล (<b>' + billTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 }) + '</b>) อยู่ ' + (diff > 0 ? '+' : '') + diff.toFixed(2) + ' บ.' + discNote + '</span>' +
        ' <button type="button" class="btn-outline-sm" data-ui-click="syncScanBillTotal">⚖️ ใช้ผลรวมรายการ</button>';
    } else {
      el.style.display = 'none';
      el.innerHTML = '';
    }
  }

  function addScanItemRow() {
    if (!_scanResult) _scanResult = normalizeParsedReceipt({});
    _scanResult.items.push({ description: '', quantity: 1, unit: 'ชิ้น', unit_price: 0, amount: 0 });
    renderScanItemsList();
  }

  function removeScanItemRow(idx) {
    if (!_scanResult) return;
    _scanResult.items.splice(Number(idx), 1);
    renderScanItemsList();
  }

  function syncScanBillTotal() {
    if (!_scanResult) return;
    var sum = round2(_scanResult.items.reduce(function (s, it) { return s + (Number(it.amount) || 0); }, 0));
    var rTotal = document.getElementById('rs-total');
    if (rTotal) rTotal.value = sum;
    _scanResult.total_amount = sum;
    updateScanDiffBanner();
  }

  function applyScannedReceipt() {
    if (!_scanResult) return;
    var vendorName = (document.getElementById('rs-vendor-name')?.value || '').trim();
    var rDate = (document.getElementById('rs-date')?.value || '').trim();
    var rBook = (document.getElementById('rs-book')?.value || '').trim();
    var rNo   = (document.getElementById('rs-no')?.value || '').trim();
    var rVat  = (document.getElementById('rs-vat')?.value || 'none');
    var rTotal = round2(parseFloat(document.getElementById('rs-total')?.value) || 0);
    var rTitle = (document.getElementById('rs-title')?.value || '').trim();

    if (_scanTarget === 'new_proc') {
      var pTitle = document.getElementById('pTitle');
      var pAmt   = document.getElementById('pAmount');
      var pDate  = document.getElementById('pDate');
      if (pTitle && rTitle) pTitle.value = rTitle;
      if (pAmt && rTotal > 0) pAmt.value = rTotal;
      if (pDate && rDate) pDate.value = rDate;
      closeReceiptScanner();
      if (typeof global.showToast === 'function') global.showToast('✅ นำข้อมูลจากใบเสร็จเติมลงฟอร์มแล้ว');
      return;
    }

    // Target: Procurement Detail modal (#procDetailOverlay)
    var replaceMode = (document.getElementById('rs-import-mode')?.value || 'replace') === 'replace';
    var cleanItems = _scanResult.items.filter(function (it) { return it.description || it.amount > 0; });
    if (cleanItems.length && typeof global.applyScannedSubItems === 'function') {
      if (!global.applyScannedSubItems(cleanItems, replaceMode)) return;
    }

    // Match vendor automatically
    var vendors = typeof global.getProcurementVendors === 'function' ? global.getProcurementVendors() : (global.VENDORS_LIST || []);
    var matchedVendor = matchVendorFromList(vendorName, _scanResult.vendor_tax_id, vendors);
    if (matchedVendor) {
      var vSel = document.getElementById('pd-vendor');
      if (vSel) vSel.value = matchedVendor.id;
    }
    if (rBook) { var bEl = document.getElementById('pd-receipt-book'); if (bEl) bEl.value = rBook; }
    if (rNo)   { var nEl = document.getElementById('pd-receipt-no'); if (nEl) nEl.value = rNo; }
    if (rDate) {
      var delEl = document.getElementById('pd-date-deliver');
      if (delEl && !delEl.value) delEl.value = rDate;
    }
    var vatEl = document.getElementById('pd-vat');
    var vatModeEl = document.getElementById('pd-vat-mode');
    if (vatEl && vatModeEl) {
      vatEl.checked = rVat !== 'none';
      vatModeEl.value = rVat === 'exclusive' ? 'exclusive' : 'inclusive';
      if (typeof global.toggleProcVatMode === 'function') global.toggleProcVatMode();
    }
    closeReceiptScanner();
    if (typeof global.showToast === 'function') {
      global.showToast('✅ นำเข้า ' + cleanItems.length + ' รายการจากใบเสร็จแล้ว — อย่าลืมกด "💾 บันทึก"');
    }
  }

  function escAttr(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var api = {
    matchVendorFromList: matchVendorFromList,
    normalizeParsedReceipt: normalizeParsedReceipt,
    parseReceiptText: parseReceiptText,
    openReceiptScanner: openReceiptScanner,
    closeReceiptScanner: closeReceiptScanner,
    handleReceiptFileInput: handleReceiptFileInput,
    runLocalTextReceiptParse: runLocalTextReceiptParse,
    addScanItemRow: addScanItemRow,
    removeScanItemRow: removeScanItemRow,
    syncScanBillTotal: syncScanBillTotal,
    updateScanDiffBanner: updateScanDiffBanner,
    applyScannedReceipt: applyScannedReceipt
  };

  global.ReceiptScanner = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
