(function(global) {
  'use strict';

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function truncate(ctx, text, maxWidth) {
    var s = String(text || '');
    if (ctx.measureText(s).width <= maxWidth) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) {
      s = s.slice(0, -1);
    }
    return s + '…';
  }

  async function renderSubstituteCard(canvas, plan) {
    if (!canvas || !canvas.getContext) return null;
    if (global.document && global.document.fonts && global.document.fonts.ready) {
      try { await global.document.fonts.ready; } catch (_) {}
    }

    var core = global.AcademicCore;
    var primarySlots = (plan.slots || []).filter(function(s) { return s.level_group === 'primary'; });
    var kgSlots = (plan.slots || []).filter(function(s) { return s.level_group === 'kindergarten'; });

    var W = 1200;
    var rowH = 56;
    var headerH = 196;
    var sectionHeaderH = 52;
    var tableHeaderH = 44;
    var footerH = 64;
    var pad = 40;

    var bodyH = 0;
    if (primarySlots.length) bodyH += sectionHeaderH + tableHeaderH + primarySlots.length * rowH + 26;
    if (kgSlots.length) bodyH += sectionHeaderH + tableHeaderH + kgSlots.length * rowH + 26;
    if (!bodyH) bodyH = 140;

    var H = pad + headerH + bodyH + footerH + pad;
    var scale = 2; // 2x Retina for sharp Thai typography in LINE
    canvas.width = W * scale;
    canvas.height = H * scale;
    canvas.style.width = '100%';
    canvas.style.height = 'auto';

    var ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // 1. Clean Clear Liquid Glass Canvas Background (high legibility under LINE compression)
    var bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#e3effd');
    bgGrad.addColorStop(0.5, '#f2f7fd');
    bgGrad.addColorStop(1, '#e6f5f1');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle ambient orbs
    var drawOrb = function(cx, cy, r, color) {
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawOrb(140, 120, 320, 'rgba(0, 117, 222, 0.16)');
    drawOrb(W - 140, 160, 280, 'rgba(14, 165, 233, 0.14)');
    drawOrb(W / 2, H - 100, 340, 'rgba(16, 185, 129, 0.13)');

    // 2. Main Glass Container
    roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.stroke();

    // 3. Header Strip
    var hx = pad + 28;
    var hy = pad + 26;
    // Fail-safe crest badge (avoids file:// tainted canvas SecurityError [F3])
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx + 34, hy + 34, 34, 0, Math.PI * 2);
    var crestGrad = ctx.createLinearGradient(hx, hy, hx + 68, hy + 68);
    crestGrad.addColorStop(0, '#0071e3');
    crestGrad.addColorStop(1, '#0f8a4b');
    ctx.fillStyle = crestGrad;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px Sarabun, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ทช', hx + 34, hy + 36);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 30px Sarabun, sans-serif';
    ctx.fillText('ตารางสอนแทน — โรงเรียนบ้านท่าชะอม', hx + 86, hy + 32);

    ctx.fillStyle = '#334155';
    ctx.font = '600 20px Sarabun, sans-serif';
    ctx.fillText(plan.dateLabel || plan.planDate || '', hx + 86, hy + 64);

    // Absent teachers pill strip (PDPA-locked: name + broad category only [F6])
    var absBoxY = hy + 88;
    roundRect(ctx, hx, absBoxY, W - pad * 2 - 56, 62, 16);
    ctx.fillStyle = 'rgba(0, 113, 227, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 113, 227, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    var absLine = (plan.absentList && plan.absentList.length)
      ? 'ครูที่ไม่อยู่: ' + plan.absentList.map(function(a) {
          return a.name + ' (' + (core ? core.sanitizeAbsenceCategory(a.category) : 'ลา') + ')';
        }).join('  ·  ')
      : 'ครูที่ไม่อยู่: ไม่มีรายการ';
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 18px Sarabun, sans-serif';
    ctx.fillText(truncate(ctx, absLine, W - pad * 2 - 92), hx + 18, absBoxY + 38);

    // 4. Table Renderer
    var curY = pad + headerH;
    var tableW = W - pad * 2 - 56;
    var cols = [
      { label: 'คาบ / เวลา', x: hx + 16, w: 185 },
      { label: 'ชั้น', x: hx + 205, w: 95 },
      { label: 'วิชา / กิจกรรม', x: hx + 305, w: 235 },
      { label: 'ครูเจ้าของคาบ', x: hx + 545, w: 225 },
      { label: 'ผู้สอนแทน / การจัดแทน', x: hx + 775, w: tableW - 785 }
    ];

    var drawSection = function(title, accentColor, group, items) {
      if (!items.length) return;
      ctx.fillStyle = accentColor;
      ctx.font = '700 21px Sarabun, sans-serif';
      ctx.fillText(title, hx, curY + 30);
      curY += sectionHeaderH;

      // Table Header
      roundRect(ctx, hx, curY, tableW, tableHeaderH, 12);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = '700 16px Sarabun, sans-serif';
      cols.forEach(function(c) {
        ctx.fillText(c.label, c.x, curY + 28);
      });
      curY += tableHeaderH;

      items.forEach(function(item, idx) {
        if (idx % 2 === 1) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.025)';
          ctx.fillRect(hx, curY, tableW, rowH);
        }
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
        ctx.beginPath();
        ctx.moveTo(hx, curY + rowH);
        ctx.lineTo(hx + tableW, curY + rowH);
        ctx.stroke();

        var meta = core ? core.getSlotMeta(group, item.slot_code) : { label: item.slot_code, time: '' };
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 17px Sarabun, sans-serif';
        ctx.fillText(meta.label, cols[0].x, curY + 24);
        ctx.fillStyle = '#64748b';
        ctx.font = '500 14px Sarabun, sans-serif';
        ctx.fillText(meta.time, cols[0].x, curY + 44);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 17px Sarabun, sans-serif';
        ctx.fillText(truncate(ctx, item.classroom, cols[1].w), cols[1].x, curY + 35);

        ctx.fillStyle = '#1e293b';
        ctx.font = '500 17px Sarabun, sans-serif';
        ctx.fillText(truncate(ctx, item.subject_label, cols[2].w), cols[2].x, curY + 35);

        ctx.fillStyle = '#475569';
        ctx.fillText(truncate(ctx, item.absent_teacher_name || item.absent_teacher_id, cols[3].w), cols[3].x, curY + 35);

        // Resolution badge
        var pillBg = 'rgba(0, 113, 227, 0.12)';
        var pillInk = '#0058b0';
        var pillText = item.substitute_teacher_name || 'ยังไม่ระบุ';
        if (item.resolution_type === 'merge_classroom') {
          pillBg = 'rgba(245, 158, 11, 0.18)';
          pillInk = '#9a5800';
          pillText = 'ควบรวม ' + (item.merge_target_classroom || '-');
        } else if (item.resolution_type === 'staff_cover') {
          pillBg = 'rgba(139, 92, 246, 0.15)';
          pillInk = '#5b21b6';
          pillText = pillText + ' (เวรดูแล)';
        }
        roundRect(ctx, cols[4].x, curY + 10, cols[4].w, 36, 18);
        ctx.fillStyle = pillBg;
        ctx.fill();
        ctx.fillStyle = pillInk;
        ctx.font = '700 16px Sarabun, sans-serif';
        ctx.fillText(truncate(ctx, pillText, cols[4].w - 22), cols[4].x + 12, curY + 34);

        curY += rowH;
      });
      curY += 26;
    };

    if (!primarySlots.length && !kgSlots.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 20px Sarabun, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ยังไม่มีรายการคาบที่ต้องจัดสอนแทนในวันนี้', W / 2, curY + 70);
      ctx.textAlign = 'left';
    } else {
      drawSection('สายประถมศึกษา (6 คาบ/วัน)', '#0058b0', 'primary', primarySlots);
      drawSection('สายอนุบาลศึกษา (ช่วงเช้า / ช่วงบ่าย)', '#0f8a4b', 'kindergarten', kgSlots);
    }

    // 5. Footer
    ctx.fillStyle = '#64748b';
    ctx.font = '500 15px Sarabun, sans-serif';
    ctx.fillText('ฝ่ายวิชาการ โรงเรียนบ้านท่าชะอม · สร้างจาก School Portal', hx, H - pad - 24);
    ctx.textAlign = 'right';
    ctx.fillText('ขอขอบคุณคุณครูทุกท่านที่ช่วยดูแลนักเรียนครับ', W - pad - 28, H - pad - 24);
    ctx.textAlign = 'left';

    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise(function(resolve, reject) {
      try {
        canvas.toBlob(function(blob) {
          if (blob) resolve(blob);
          else reject(new Error('สร้างไฟล์ PNG ไม่สำเร็จ'));
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });
  }

  async function downloadCardPng(canvas, filename) {
    var blob = await canvasToBlob(canvas);
    var url = URL.createObjectURL(blob);
    var a = global.document.createElement('a');
    a.href = url;
    a.download = filename || 'ตารางสอนแทน.png';
    global.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1500);
  }

  async function shareCardPng(canvas, filename, title) {
    var blob = await canvasToBlob(canvas);
    var file = new File([blob], filename || 'ตารางสอนแทน.png', { type: 'image/png' });
    if (global.navigator && global.navigator.canShare && global.navigator.canShare({ files: [file] })) {
      await global.navigator.share({ files: [file], title: title || 'ตารางสอนแทน โรงเรียนบ้านท่าชะอม' });
      return 'shared';
    }
    await downloadCardPng(canvas, filename);
    return 'downloaded';
  }

  // Safari-safe Clipboard API: passes Promise<Blob> directly inside click gesture [F3]
  async function copyCardPngSafariSafe(canvas) {
    if (!global.navigator || !global.navigator.clipboard || typeof global.ClipboardItem === 'undefined') {
      throw new Error('เบราว์เซอร์นี้ไม่รองรับการคัดลอกรูปภาพอัตโนมัติ กรุณากดบันทึกรูปภาพแทนครับ');
    }
    var item = new global.ClipboardItem({ 'image/png': canvasToBlob(canvas) });
    await global.navigator.clipboard.write([item]);
    return true;
  }

  global.SubstituteCard = Object.freeze({
    renderSubstituteCard: renderSubstituteCard,
    downloadCardPng: downloadCardPng,
    shareCardPng: shareCardPng,
    copyCardPngSafariSafe: copyCardPngSafariSafe
  });
})(typeof window !== 'undefined' ? window : globalThis);
