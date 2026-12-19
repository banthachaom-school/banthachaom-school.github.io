/* ============================================================================
   Student Randomizer Studio — 6 Interactive Classroom Modes
   Modes: duck | ufo | claw | siamsi | balloon | cauldron
   Strict CSP-safe (external script, no inline handlers).
   Pulls live student roster from AcademicAppBridge.getSnapshot().
   ============================================================================ */
(function (global) {
  'use strict';

  var ROOM_ORDER = ['อ.1', 'อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];
  var STORAGE_KEY = 'banthachaom_acad_randomizer_v1';

  var MODES = [
    { id: 'duck', icon: '🦆', label: 'แข่งเรือเป็ด', accent: '#0284c7', hint: 'เป็ดยางล่องคลองท่าชะอม ติดเทอร์โบแซงกันเข้าเส้นชัย!' },
    { id: 'ufo', icon: '🛸', label: 'จานบิน UFO', accent: '#10b981', hint: 'ยาน UFO กวาดลำแสงเหนือสนามโรงเรียน แล้วดูดผู้โชคดีขึ้นยาน!' },
    { id: 'claw', icon: '🕹️', label: 'ตู้คีบกาชาปอง', accent: '#dc2626', hint: 'แขนคีบหย่อนลงไปคีบแคปซูลหลากสีแล้วเปิดเผยชื่อ!' },
    { id: 'siamsi', icon: '🎋', label: 'เขย่าเซียมซี', accent: '#b91c1c', hint: 'เขย่ากระบอกไม้ไผ่จนไม้ติ้วกระเด้งออกพร้อมคำทำนายฮาๆ!' },
    { id: 'balloon', icon: '🎈', label: 'ลูกโป่งลุ้นแตก', accent: '#db2777', hint: 'สูบลมลูกโป่งพองโตขึ้นเรื่อยๆ จนปัง! กระดาษโปรยเผยชื่อ' },
    { id: 'cauldron', icon: '🧪', label: 'หม้อปรุงยาพ่อมด', accent: '#7c3aed', hint: 'ขวดน้ำยารายชื่อหลอมรวมในหม้อเดือดปุดๆ พ่นชื่อออกมา!' }
  ];

  var FORTUNES = [
    'ดวงรุ่งเรื่องการตอบคำถาม ตอบถูกได้เสียงปรบมือทั้งห้อง!',
    'วันนี้สมองแล่นเป็นพิเศษ พูดอะไรครูก็พยักหน้ายิ้ม!',
    'ออร่าความเป็นผู้นำจับ เตรียมโชว์สกิลให้เพื่อนทึ่ง!',
    'โชคดีระดับท็อป ตอบสั้นๆ ก็ได้ใจความ!',
    'พลังมิตรภาพมาเต็ม เพื่อนข้างๆ พร้อมกระซิบให้กำลังใจ!',
    'วันนี้ดาวเด่นประจำห้อง ออกมาแสดงฝีมือได้เลย!'
  ];

  var PALETTE = [
    '#ef4444', '#f97316', '#f59e0b', '#eab308',
    '#84cc16', '#22c55e', '#10b981', '#14b8a6',
    '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
    '#8b5cf6', '#a855f7', '#d946ef', '#ec4899'
  ];

  var state = {
    mode: 'duck',
    classroom: 'ALL',
    source: 'registry', // 'registry' | 'custom'
    customText: '',
    excludedKeys: {},
    pickedKeys: {},
    noRepeat: true,
    pickCount: 1,
    soundOn: true,
    groupCount: 3,
    groups: null,
    // runtime
    pool: [],
    allRoster: [],
    winners: [],
    lastFortune: '',
    phase: 'idle', // 'idle' | 'running' | 'done'
    animStart: 0,
    animDuration: 3600,
    rafId: 0,
    scene: null,
    confetti: [],
    cw: 720,
    ch: 405,
    audioCtx: null,
    lastSfxTime: 0,
    initialized: false,
    drawerOpen: false
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadPrefs() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        if (MODES.some(function (m) { return m.id === saved.mode; })) state.mode = saved.mode;
        if (typeof saved.classroom === 'string') state.classroom = saved.classroom;
        if (saved.source === 'custom' || saved.source === 'registry') state.source = saved.source;
        if (typeof saved.customText === 'string') state.customText = saved.customText;
        if (typeof saved.noRepeat === 'boolean') state.noRepeat = saved.noRepeat;
        if (typeof saved.soundOn === 'boolean') state.soundOn = saved.soundOn;
        if (Number(saved.pickCount) >= 1 && Number(saved.pickCount) <= 10) state.pickCount = Number(saved.pickCount);
        if (Number(saved.groupCount) >= 2 && Number(saved.groupCount) <= 8) state.groupCount = Number(saved.groupCount);
      }
    } catch (e) {}
  }

  function savePrefs() {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        mode: state.mode,
        classroom: state.classroom,
        source: state.source,
        customText: state.customText,
        noRepeat: state.noRepeat,
        soundOn: state.soundOn,
        pickCount: state.pickCount,
        groupCount: state.groupCount
      }));
    } catch (e) {}
  }

  function shortDisplayName(student) {
    if (!student) return '';
    if (student.isCustom) return String(student.name || '').trim();
    var first = String(student.first_name || '').trim();
    var last = String(student.last_name || '').trim();
    if (first && last) return first + ' ' + last.charAt(0) + '.';
    return first || String(student.name || student.school_student_number || '');
  }

  function fullDisplayName(student) {
    if (!student) return '';
    if (student.isCustom) return String(student.name || '').trim();
    var prefix = String(student.prefix || '').trim();
    var first = String(student.first_name || '').trim();
    var last = String(student.last_name || '').trim();
    var full = (prefix + first + (last ? ' ' + last : '')).trim();
    return full || String(student.name || student.school_student_number || '');
  }

  function studentKey(s) {
    if (s.isCustom) return 'c:' + s.key;
    return 'r:' + String(s.school_student_number || s.id || fullDisplayName(s));
  }

  function roomSortKey(room) {
    var r = String(room || '').trim();
    var idx = ROOM_ORDER.indexOf(r);
    if (idx !== -1) return idx;
    return 999;
  }

  function getSnapshotStudents() {
    var bridge = global.AcademicAppBridge;
    if (!bridge || typeof bridge.getSnapshot !== 'function') return [];
    var snap = bridge.getSnapshot();
    var yr = snap && snap.academicYear ? String(snap.academicYear) : '';
    return (Array.isArray(snap && snap.students) ? snap.students : []).filter(function (s) {
      if (!s) return false;
      if (yr && s.academic_year && String(s.academic_year) !== yr) return false;
      if (s.status && s.status !== 'active') return false;
      return true;
    });
  }

  function getAvailableRooms() {
    var list = getSnapshotStudents();
    var set = {};
    list.forEach(function (s) {
      var rm = String(s.classroom || '').trim();
      if (rm) set[rm] = true;
    });
    return Object.keys(set).sort(function (a, b) {
      var ka = roomSortKey(a), kb = roomSortKey(b);
      if (ka !== kb) return ka - kb;
      return a.localeCompare(b, 'th');
    });
  }

  function rebuildRoster() {
    if (state.source === 'custom') {
      var lines = String(state.customText || '')
        .split(/\r?\n/)
        .map(function (l) { return l.trim(); })
        .filter(Boolean);
      state.allRoster = lines.map(function (name, idx) {
        return {
          isCustom: true,
          key: idx + ':' + name,
          name: name,
          student_no: idx + 1,
          classroom: 'กำหนดเอง',
          color: PALETTE[idx % PALETTE.length]
        };
      });
    } else {
      var raw = getSnapshotStudents().filter(function (s) {
        if (state.classroom && state.classroom !== 'ALL') {
          return String(s.classroom || '').trim() === state.classroom;
        }
        return true;
      });
      raw.sort(function (a, b) {
        var ra = roomSortKey(a.classroom), rb = roomSortKey(b.classroom);
        if (ra !== rb) return ra - rb;
        var na = a.student_no != null && a.student_no !== '' ? Number(a.student_no) : 9999;
        var nb = b.student_no != null && b.student_no !== '' ? Number(b.student_no) : 9999;
        if (na !== nb) return na - nb;
        return String(a.first_name || '').localeCompare(String(b.first_name || ''), 'th');
      });
      state.allRoster = raw.map(function (s, idx) {
        return Object.assign({}, s, {
          key: studentKey(s),
          color: PALETTE[idx % PALETTE.length]
        });
      });
    }

    state.pool = state.allRoster.filter(function (s) {
      var k = s.key || studentKey(s);
      if (state.excludedKeys[k]) return false;
      if (state.noRepeat && state.pickedKeys[k]) return false;
      return true;
    });
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function prefersReducedMotion() {
    try {
      return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { return false; }
  }

  /* ======================== Web Audio API SFX ======================== */
  function ensureAudio() {
    if (!state.soundOn) return null;
    try {
      if (!state.audioCtx) {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        state.audioCtx = new AC();
      }
      if (state.audioCtx.state === 'suspended') {
        state.audioCtx.resume().catch(function () {});
      }
      return state.audioCtx;
    } catch (e) { return null; }
  }

  function playTone(freq, dur, type, vol, endFreq) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      gain.gain.setValueAtTime(vol || 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (e) {}
  }

  function playNoiseBurst(dur, vol) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var bufSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      var gain = ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch (e) {}
  }

  function playStartSfx(mode) {
    if (!state.soundOn) return;
    if (mode === 'duck') { playTone(980, 0.12, 'triangle', 0.09, 1480); setTimeout(function () { playTone(1240, 0.18, 'triangle', 0.08, 1680); }, 110); }
    else if (mode === 'ufo') { playTone(260, 0.32, 'sine', 0.08, 620); }
    else if (mode === 'claw') { playTone(320, 0.12, 'square', 0.04, 480); }
    else if (mode === 'siamsi') { playTone(520, 0.06, 'triangle', 0.08, 280); }
    else if (mode === 'balloon') { playTone(180, 0.12, 'sine', 0.07, 360); }
    else if (mode === 'cauldron') { playTone(210, 0.22, 'sine', 0.07, 420); }
  }

  function playTickSfx(mode, t) {
    if (!state.soundOn) return;
    var now = performance.now();
    var minGap = mode === 'siamsi' ? 115 : mode === 'balloon' ? Math.max(120, 420 - t * 320) : 220;
    if (now - state.lastSfxTime < minGap) return;
    state.lastSfxTime = now;
    if (mode === 'duck') playTone(600 + Math.random() * 240, 0.05, 'sine', 0.03, 900);
    else if (mode === 'ufo') playTone(340 + Math.sin(t * 20) * 180, 0.09, 'sine', 0.035);
    else if (mode === 'claw') playTone(240 + t * 80, 0.05, 'triangle', 0.03);
    else if (mode === 'siamsi') playTone(760 + Math.random() * 380, 0.04, 'triangle', 0.07, 320);
    else if (mode === 'balloon') playTone(220 + t * 440, 0.09, 'sine', 0.06, 320 + t * 520);
    else if (mode === 'cauldron') playTone(180 + Math.random() * 280, 0.08, 'sine', 0.045, 520 + Math.random() * 200);
  }

  function playWinSfx(mode) {
    if (!state.soundOn) return;
    if (mode === 'balloon') playNoiseBurst(0.24, 0.18);
    var notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function (n, idx) {
      setTimeout(function () { playTone(n, 0.24, 'triangle', 0.085); }, idx * 95);
    });
  }

  /* ======================== Confetti ======================== */
  function spawnConfetti(w, h, count) {
    var out = [];
    for (var i = 0; i < (count || 80); i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 2.5 + Math.random() * 7;
      out.push({
        x: w * 0.5 + (Math.random() - 0.5) * 80,
        y: h * 0.44 + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        alpha: 1
      });
    }
    state.confetti = out;
  }

  function drawConfetti(ctx, w, h) {
    if (!state.confetti.length) return;
    state.confetti.forEach(function (p) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.16;
      p.rot += p.vr;
      p.alpha = Math.max(0, p.alpha - 0.008);
      if (p.alpha <= 0 || p.y > h + 30) return;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      ctx.restore();
    });
    state.confetti = state.confetti.filter(function (p) { return p.alpha > 0.01 && p.y <= h + 40; });
  }

  /* ======================== Canvas Helpers ======================== */
  function roundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawPill(ctx, text, cx, cy, bg, fg, fontSize) {
    ctx.save();
    ctx.font = '700 ' + (fontSize || 13) + 'px Sarabun, sans-serif';
    var tw = ctx.measureText(text).width;
    var pw = tw + 16;
    var ph = (fontSize || 13) + 10;
    roundRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }

  function sampleDisplayRoster(maxCount) {
    var list = state.pool.length ? state.pool : state.allRoster;
    if (!list.length) return [];
    if (list.length <= maxCount) return list.slice();
    // Always include winners when animating/done
    var wKeys = {};
    state.winners.forEach(function (w) { wKeys[w.key] = true; });
    var picked = list.filter(function (s) { return wKeys[s.key]; });
    var rest = shuffle(list.filter(function (s) { return !wKeys[s.key]; }));
    return shuffle(picked.concat(rest.slice(0, Math.max(0, maxCount - picked.length))));
  }

  function buildScene(mode, w, h) {
    var cast = sampleDisplayRoster(mode === 'duck' ? 12 : mode === 'balloon' ? 12 : mode === 'ufo' ? 10 : mode === 'claw' ? 18 : 16);
    var winnerMap = {};
    state.winners.forEach(function (ww) { winnerMap[ww.key] = true; });

    if (mode === 'duck') {
      return {
        racers: cast.map(function (s, idx) {
          var isWin = !!winnerMap[s.key];
          return {
            s: s,
            lane: idx,
            phase: Math.random() * 6.28,
            wobbleFreq: 3.5 + Math.random() * 2.5,
            boostAt: 0.25 + Math.random() * 0.55,
            targetFinish: isWin ? 1 : (0.70 + Math.random() * 0.22),
            isWin: isWin
          };
        })
      };
    }

    if (mode === 'ufo') {
      var cols = Math.max(1, cast.length);
      return {
        stars: Array.from({ length: 42 }, function () {
          return { x: Math.random() * w, y: Math.random() * h * 0.58, r: 1 + Math.random() * 2.2, p: Math.random() * 6.28 };
        }),
        kids: cast.map(function (s, idx) {
          var isWin = !!winnerMap[s.key];
          return {
            s: s,
            baseX: w * (0.09 + (0.82 * idx) / Math.max(1, cols - 1 || 1)),
            y: h * 0.80,
            phase: Math.random() * 6.28,
            isWin: isWin
          };
        }),
        targetIdx: Math.max(0, cast.findIndex(function (s) { return !!winnerMap[s.key]; }))
      };
    }

    if (mode === 'claw') {
      var colsC = Math.max(4, Math.min(7, Math.ceil(Math.sqrt(Math.max(cast.length, 6) * 1.4))));
      var boxW = Math.min(w * 0.78, 620);
      var boxX = (w - boxW) / 2;
      var boxBottom = h * 0.88;
      var radius = Math.max(20, Math.min(31, boxW / (colsC * 2.3)));
      var balls = cast.map(function (s, idx) {
        var row = Math.floor(idx / colsC);
        var col = idx % colsC;
        var rowOffset = (row % 2) * (radius * 0.7);
        var bx = boxX + radius * 1.2 + col * ((boxW - radius * 2.4) / Math.max(1, colsC - 1)) + rowOffset * 0.3;
        bx = Math.max(boxX + radius + 6, Math.min(boxX + boxW - radius - 6, bx));
        var by = boxBottom - radius - 6 - row * (radius * 1.62);
        return {
          s: s,
          x: bx,
          y: by,
          baseX: bx,
          baseY: by,
          r: radius,
          isWin: !!winnerMap[s.key]
        };
      });
      var winBall = balls.find(function (b) { return b.isWin; }) || balls[0];
      return { balls: balls, winBall: winBall, boxX: boxX, boxW: boxW, boxBottom: boxBottom };
    }

    if (mode === 'siamsi') {
      var sticks = Array.from({ length: 18 }, function (_, idx) {
        return {
          idx: idx,
          angle: ((idx / 17) - 0.5) * 0.58,
          height: 115 + (idx % 4) * 10,
          isWin: idx === 9
        };
      });
      return { sticks: sticks };
    }

    if (mode === 'balloon') {
      var count = Math.max(1, cast.length);
      var rows = count > 6 ? 2 : 1;
      var perRow = Math.ceil(count / rows);
      return {
        balloons: cast.map(function (s, idx) {
          var row = Math.floor(idx / perRow);
          var col = idx % perRow;
          var inThisRow = row === rows - 1 ? count - row * perRow : perRow;
          var bx = w * (0.14 + (0.72 * col) / Math.max(1, inThisRow - 1 || 1));
          if (inThisRow === 1) bx = w * 0.5;
          var by = rows === 1 ? h * 0.48 : (row === 0 ? h * 0.34 : h * 0.64);
          return {
            s: s,
            x: bx,
            y: by,
            phase: Math.random() * 6.28,
            isWin: !!winnerMap[s.key]
          };
        })
      };
    }

    // cauldron
    return {
      bottles: cast.map(function (s, idx) {
        var angle = (idx / Math.max(1, cast.length)) * Math.PI * 2;
        return {
          s: s,
          angle: angle,
          radX: Math.min(w * 0.38, 280),
          radY: Math.min(h * 0.22, 110),
          isWin: !!winnerMap[s.key]
        };
      }),
      bubbles: Array.from({ length: 24 }, function () {
        return { x: Math.random(), y: Math.random(), r: 5 + Math.random() * 14, sp: 0.4 + Math.random() * 0.9 };
      })
    };
  }

  /* ======================== 6 Mode Renderers ======================== */
  function renderDuck(ctx, w, h, t, nowSec) {
    // Water gradient
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(1, '#0369a1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Banks
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = '#22c55e';
    for (var gx = 10; gx < w; gx += 42) {
      ctx.beginPath(); ctx.arc(gx, 26, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(gx + 16, h - 26, 9, 0, Math.PI * 2); ctx.fill();
    }

    // Animated ripples
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (var ry = 46; ry < h - 36; ry += 36) {
      var off = (nowSec * 90 + ry * 3) % 140;
      for (var rx = -off; rx < w + 140; rx += 140) {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + 28, ry - 5, rx + 56, ry);
        ctx.stroke();
      }
    }

    // Finish line checkered buoys
    var finishX = w - 68;
    for (var fy = 26; fy < h - 26; fy += 18) {
      var idxF = Math.floor((fy - 26) / 18);
      ctx.fillStyle = idxF % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(finishX, fy, 12, Math.min(18, h - 26 - fy));
    }
    drawPill(ctx, 'เส้นชัย', finishX + 6, 15, '#fef08a', '#713f12', 11);

    var racers = (state.scene && state.scene.racers) || [];
    if (!racers.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน — เลือกห้องเรียนหรือเพิ่มชื่อด้านล่าง');
      return;
    }

    var startX = Math.min(128, Math.max(86, w * 0.24));
    var span = Math.max(80, finishX - startX - 24);
    var topY = 52;
    var laneH = (h - 94) / Math.max(1, racers.length);

    racers.forEach(function (r, idx) {
      var baseY = topY + laneH * idx + laneH / 2;
      // Lane divider
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(16, topY + laneH * (idx + 1));
      ctx.lineTo(finishX - 4, topY + laneH * (idx + 1));
      ctx.stroke();
      ctx.setLineDash([]);

      var progress = 0;
      if (state.phase === 'idle') {
        progress = 0.02 + Math.sin(nowSec * 2.1 + r.phase) * 0.012;
      } else if (state.phase === 'running') {
        var ease = t * t * (3 - 2 * t);
        var burst = Math.sin((t - r.boostAt) * Math.PI * 3.5) * 0.065 * (1 - t);
        progress = Math.max(0.01, Math.min(1.01, ease * r.targetFinish + burst));
        if (r.isWin && t > 0.72) {
          progress = Math.max(progress, (t - 0.72) / 0.28 * 0.22 + 0.78);
        }
      } else {
        progress = r.isWin ? 1.02 : r.targetFinish;
      }

      var dx = startX + span * progress;
      var dy = baseY + Math.sin(nowSec * r.wobbleFreq + r.phase) * 3.5;

      // Water wake
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(dx - 16, dy + 8, 16, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Duck body (rubber duck!)
      var size = Math.max(0.75, Math.min(1.18, laneH / 34));
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(size, size);
      // body
      ctx.fillStyle = r.isWin && state.phase === 'done' ? '#fde047' : '#facc15';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 4, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // wing
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.ellipse(-2, 4, 7, 4.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // head
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(10, -7, 8.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(13, -8.5, 1.8, 0, Math.PI * 2); ctx.fill();
      // beak
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(17, -7); ctx.lineTo(25, -4.5); ctx.lineTo(17, -2); ctx.closePath();
      ctx.fill();
      // bandana color per duck
      ctx.fillStyle = r.s.color;
      ctx.fillRect(3, -1, 13, 3.5);
      ctx.restore();

      // Name pennant (placed cleanly to the left of the duck, never covering the duck!)
      var label = shortDisplayName(r.s);
      var pillBg = r.isWin && state.phase === 'done' ? '#fef08a' : 'rgba(15,23,42,0.78)';
      var pillFg = r.isWin && state.phase === 'done' ? '#713f12' : '#f8fafc';
      var fz = Math.max(10.5, Math.min(13, laneH * 0.34));
      ctx.save();
      ctx.font = '700 ' + fz + 'px Sarabun, sans-serif';
      var tw = ctx.measureText(label).width;
      var pw = tw + 16;
      var pillCx = Math.max(pw / 2 + 8, dx - 26 - pw / 2);
      ctx.restore();
      drawPill(ctx, label, pillCx, dy - 1, pillBg, pillFg, fz);
    });
  }

  function renderUfo(ctx, w, h, t, nowSec) {
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1120');
    sky.addColorStop(0.65, '#1e1b4b');
    sky.addColorStop(1, '#0f172a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Stars
    var stars = (state.scene && state.scene.stars) || [];
    stars.forEach(function (st) {
      var alpha = 0.45 + Math.sin(nowSec * 3 + st.p) * 0.45;
      ctx.fillStyle = 'rgba(255,255,240,' + alpha.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    });

    // Moon
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath(); ctx.arc(w - 76, 62, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111633';
    ctx.beginPath(); ctx.arc(w - 65, 56, 22, 0, Math.PI * 2); ctx.fill();

    // School silhouette ground
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
    ctx.fillStyle = '#022c22';
    ctx.fillRect(w * 0.08, h * 0.69, 95, h * 0.09);
    ctx.beginPath(); ctx.moveTo(w * 0.06, h * 0.69); ctx.lineTo(w * 0.08 + 47, h * 0.62); ctx.lineTo(w * 0.08 + 109, h * 0.69); ctx.fill();

    var kids = (state.scene && state.scene.kids) || [];
    if (!kids.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน');
      return;
    }

    var targetKid = kids[state.scene.targetIdx] || kids[0];
    var ufoX = w * 0.5;
    var ufoY = h * 0.22 + Math.sin(nowSec * 2.5) * 6;
    var beamOn = false;

    if (state.phase === 'idle') {
      ufoX = w * 0.5 + Math.sin(nowSec * 0.8) * (w * 0.26);
    } else if (state.phase === 'running') {
      if (t < 0.70) {
        // Sweep & fake-out hovers
        var sweep = Math.sin(t * Math.PI * 5.2) * Math.cos(t * 2.4);
        ufoX = w * 0.5 + sweep * (w * 0.36);
        beamOn = t > 0.15;
      } else {
        var lockT = Math.min(1, (t - 0.70) / 0.16);
        var prevX = w * 0.5;
        ufoX = prevX + (targetKid.baseX - prevX) * lockT;
        beamOn = true;
      }
    } else {
      ufoX = targetKid.baseX;
      beamOn = true;
    }

    // Tractor beam
    if (beamOn) {
      var bGrad = ctx.createLinearGradient(ufoX, ufoY + 12, ufoX, h * 0.85);
      bGrad.addColorStop(0, 'rgba(52,211,153,0.68)');
      bGrad.addColorStop(1, 'rgba(16,185,129,0.06)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(ufoX - 28, ufoY + 14);
      ctx.lineTo(ufoX + 28, ufoY + 14);
      ctx.lineTo(ufoX + 78, h * 0.86);
      ctx.lineTo(ufoX - 78, h * 0.86);
      ctx.closePath();
      ctx.fill();
    }

    // Kids on ground
    kids.forEach(function (k) {
      var lift = 0;
      if (k.isWin && state.phase === 'running' && t > 0.76) {
        lift = Math.min(1, (t - 0.76) / 0.24) * (h * 0.44);
      } else if (k.isWin && state.phase === 'done') {
        lift = h * 0.34 + Math.sin(nowSec * 3) * 8;
      }
      var kx = k.baseX + (lift > 0 ? Math.sin(nowSec * 8) * 6 : Math.sin(nowSec * 2 + k.phase) * 4);
      var ky = k.y - lift;

      ctx.save();
      ctx.translate(kx, ky);
      if (lift > 0) ctx.rotate(Math.sin(nowSec * 6) * 0.18);
      // body
      ctx.fillStyle = k.s.color;
      roundRect(ctx, -10, -2, 20, 22, 6);
      ctx.fill();
      // head
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(0, -11, 10, 0, Math.PI * 2); ctx.fill();
      // eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-3.5, -12, 1.5, 0, Math.PI * 2); ctx.arc(3.5, -12, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      drawPill(ctx, shortDisplayName(k.s), kx, ky + 32, k.isWin && lift > 0 ? '#6ee7b7' : 'rgba(15,23,42,0.76)', k.isWin && lift > 0 ? '#064e3b' : '#f8fafc', 11);
    });

    // UFO saucer
    ctx.save();
    ctx.translate(ufoX, ufoY);
    // glass dome
    ctx.fillStyle = 'rgba(167,243,208,0.8)';
    ctx.beginPath(); ctx.arc(0, -8, 28, Math.PI, 0); ctx.fill();
    // body
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.ellipse(0, 0, 56, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.ellipse(0, 5, 42, 9, 0, 0, Math.PI * 2); ctx.fill();
    // lights
    for (var li = -36; li <= 36; li += 18) {
      var glow = (Math.floor(nowSec * 8) + li) % 2 === 0;
      ctx.fillStyle = glow ? '#34d399' : '#facc15';
      ctx.beginPath(); ctx.arc(li, 0, 4.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function renderClaw(ctx, w, h, t, nowSec) {
    // Arcade cabinet backdrop
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#991b1b');
    bg.addColorStop(1, '#450a0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (!state.scene || !state.scene.balls || !state.scene.balls.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน');
      return;
    }

    var bx = state.scene.boxX;
    var bw = state.scene.boxW;
    var bottom = state.scene.boxBottom;
    var top = 46;

    // Marquee banner
    drawPill(ctx, 'ตู้คีบกาชาปอง ท่าชะอม', w / 2, 24, '#fef3c7', '#991b1b', 14);

    // Glass interior
    ctx.fillStyle = '#0f3d3e';
    roundRect(ctx, bx, top, bw, bottom - top, 14);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Claw rails
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx + 6, top + 12, bw - 12, 8);

    var winBall = state.scene.winBall;
    var clawX = w / 2;
    var clawY = top + 36;
    var grabbed = false;

    if (state.phase === 'idle') {
      clawX = w / 2 + Math.sin(nowSec * 1.4) * (bw * 0.25);
    } else if (state.phase === 'running') {
      if (t < 0.35) {
        // Patrol
        var pt = t / 0.35;
        clawX = bx + bw * 0.2 + Math.sin(pt * Math.PI * 2.5) * bw * 0.3 + pt * (winBall.baseX - (bx + bw * 0.5));
        clawX = Math.max(bx + 36, Math.min(bx + bw - 36, clawX));
      } else if (t < 0.58) {
        clawX = winBall.baseX;
        var dt = (t - 0.35) / 0.23;
        clawY = top + 36 + dt * (winBall.baseY - top - 52);
      } else if (t < 0.85) {
        grabbed = true;
        clawX = winBall.baseX;
        var ut = (t - 0.58) / 0.27;
        clawY = winBall.baseY - 16 - ut * (winBall.baseY - top - 78);
      } else {
        grabbed = true;
        var mt = (t - 0.85) / 0.15;
        clawX = winBall.baseX + (w / 2 - winBall.baseX) * mt;
        clawY = top + 62 + mt * 12;
      }
    } else {
      grabbed = true;
      clawX = w / 2;
      clawY = h * 0.42;
    }

    // Cable + Claw (draw before popped winner ball when done so prongs don't slash across the winner)
    function drawClawArm() {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(clawX, top + 16); ctx.lineTo(clawX, clawY - 12); ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(clawX - 12, clawY - 16, 24, 14);
      var spread = grabbed ? 14 : 26;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(clawX - 8, clawY - 4); ctx.lineTo(clawX - spread, clawY + 18); ctx.lineTo(clawX - spread * 0.55, clawY + 34);
      ctx.moveTo(clawX + 8, clawY - 4); ctx.lineTo(clawX + spread, clawY + 18); ctx.lineTo(clawX + spread * 0.55, clawY + 34);
      ctx.stroke();
    }

    if (state.phase === 'done') drawClawArm();

    // Balls inside (draw winning ball last so it sits on top!)
    var orderedBalls = state.scene.balls.slice().sort(function (a, b) {
      return (a.isWin ? 1 : 0) - (b.isWin ? 1 : 0);
    });
    orderedBalls.forEach(function (b) {
      var x = b.baseX;
      var y = b.baseY;
      if (b.isWin && grabbed) {
        x = clawX;
        y = clawY + b.r * 0.88;
      } else if (state.phase === 'running' && t > 0.45 && t < 0.72) {
        x += Math.sin(nowSec * 16 + b.baseX) * 1.8;
      }

      // Gachapon 2-tone capsule
      ctx.save();
      ctx.translate(x, y);
      if (b.isWin && state.phase === 'done') {
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 24;
        ctx.scale(1.65, 1.65);
      }
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf7';
      ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, b.r, Math.PI, 0);
      ctx.fillStyle = b.s.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      // shine
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(-b.r * 0.35, -b.r * 0.38, b.r * 0.22, b.r * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
      // label
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 ' + Math.max(9.5, b.r * 0.44) + 'px Sarabun, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var shortN = String(b.s.first_name || b.s.name || '').slice(0, 6);
      ctx.fillText(shortN, 0, b.r * 0.32);
      ctx.restore();
    });

    if (state.phase !== 'done') drawClawArm();

    // Subtle glass glare
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(bx + 18, top + 6);
    ctx.lineTo(bx + 88, top + 6);
    ctx.lineTo(bx + 18, bottom - 6);
    ctx.closePath();
    ctx.fill();
  }

  function renderSiamsi(ctx, w, h, t, nowSec) {
    var bg = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.72);
    bg.addColorStop(0, '#b91c1c');
    bg.addColorStop(1, '#450a0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Decorative gold halo
    ctx.strokeStyle = 'rgba(251,191,36,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w / 2, h * 0.52, Math.min(w, h) * 0.36, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([8, 10]);
    ctx.beginPath(); ctx.arc(w / 2, h * 0.52, Math.min(w, h) * 0.41, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    var shakeX = 0, shakeY = 0, tilt = 0;
    if (state.phase === 'running' && t < 0.72) {
      var intensity = Math.sin(t / 0.72 * Math.PI);
      shakeX = Math.sin(nowSec * 38) * 14 * intensity;
      shakeY = Math.abs(Math.cos(nowSec * 34)) * -18 * intensity;
      tilt = Math.sin(nowSec * 28) * 0.22 * intensity;
    }

    var cx = w / 2 + shakeX;
    var cy = h * 0.62 + shakeY;

    // Sticks inside cup
    var sticks = (state.scene && state.scene.sticks) || [];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    sticks.forEach(function (st) {
      var pop = 0;
      if (st.isWin && state.phase === 'running') {
        if (t > 0.45 && t <= 0.78) pop = ((t - 0.45) / 0.33) * 58;
        else if (t > 0.78) pop = 58 + ((t - 0.78) / 0.22) * 90;
      } else if (st.isWin && state.phase === 'done') {
        pop = 128;
      } else if (state.phase === 'running' && t < 0.72) {
        pop = Math.sin(nowSec * 32 + st.idx) * 10;
      }
      ctx.save();
      ctx.rotate(st.angle);
      ctx.fillStyle = st.isWin && pop > 40 ? '#fde68a' : '#f5deb3';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.2;
      roundRect(ctx, -5.5, -st.height - pop, 11, st.height, 4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-5.5, -st.height - pop, 11, 18);
      ctx.restore();
    });

    // Bamboo lacquer cylinder
    var cupGrad = ctx.createLinearGradient(-58, 0, 58, 0);
    cupGrad.addColorStop(0, '#7f1d1d');
    cupGrad.addColorStop(0.45, '#dc2626');
    cupGrad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = cupGrad;
    roundRect(ctx, -56, -24, 112, 134, 14);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Gold label plaque
    ctx.fillStyle = '#fef3c7';
    roundRect(ctx, -38, 12, 76, 56, 8);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.font = '700 18px Sarabun, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('เซียมซี', 0, 32);
    ctx.font = '600 12px Sarabun, sans-serif';
    ctx.fillText('ท่าชะอม', 0, 52);
    ctx.restore();

    if (!state.pool.length && !state.allRoster.length) {
      drawPill(ctx, 'ยังไม่มีรายชื่อนักเรียน', w / 2, h * 0.2, 'rgba(15,23,42,0.78)', '#fef3c7', 14);
    } else if (state.phase === 'done' && state.winners.length) {
      drawPill(ctx, shortDisplayName(state.winners[0]), w / 2, Math.max(46, h * 0.16), '#fef08a', '#7f1d1d', 15);
    }
  }

  function renderBalloon(ctx, w, h, t, nowSec) {
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#f472b6');
    sky.addColorStop(0.55, '#fce7f3');
    sky.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Bunting flags
    for (var bx = 0; bx < w; bx += 38) {
      ctx.fillStyle = PALETTE[(bx / 38) % PALETTE.length];
      ctx.beginPath();
      ctx.moveTo(bx, 0); ctx.lineTo(bx + 38, 0); ctx.lineTo(bx + 19, 24);
      ctx.closePath();
      ctx.fill();
    }

    var balloons = (state.scene && state.scene.balloons) || [];
    if (!balloons.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน');
      return;
    }

    balloons.forEach(function (bl) {
      var isWinner = bl.isWin;
      var popped = isWinner && state.phase === 'done';
      var scale = 1;
      var wobble = 0;
      if (state.phase === 'running' && isWinner) {
        scale = 1 + t * 1.15 + Math.sin(t * 28) * 0.06;
        wobble = Math.sin(nowSec * (12 + t * 30)) * 5 * t;
      } else if (state.phase === 'running') {
        scale = Math.max(0.75, 1 - t * 0.14);
      }

      if (popped) return;

      var x = bl.x + wobble;
      var y = bl.y + Math.sin(nowSec * 2 + bl.phase) * 5;
      var rx = 28 * scale;
      var ry = 34 * scale;

      // String
      ctx.strokeStyle = 'rgba(71,85,105,0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y + ry);
      ctx.quadraticCurveTo(x + 8, y + ry + 26, x - 4, y + ry + 52);
      ctx.stroke();

      // Balloon body
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = bl.s.color;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      // shine
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.beginPath(); ctx.ellipse(-rx * 0.36, -ry * 0.32, rx * 0.2, ry * 0.3, -0.4, 0, Math.PI * 2); ctx.fill();

      // Expressive cute face (sweats when inflating!)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-rx * 0.24, -ry * 0.05, 2.5 * scale, 0, Math.PI * 2); ctx.arc(rx * 0.24, -ry * 0.05, 2.5 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (isWinner && state.phase === 'running' && t > 0.4) {
        ctx.arc(0, ry * 0.25, 5 * scale, 0, Math.PI * 2);
      } else {
        ctx.arc(0, ry * 0.14, 6 * scale, 0.2, Math.PI - 0.2);
      }
      ctx.stroke();
      ctx.restore();

      drawPill(ctx, shortDisplayName(bl.s), x, y + ry + 16, 'rgba(255,255,255,0.92)', '#0f172a', 11);
    });
  }

  function renderCauldron(ctx, w, h, t, nowSec) {
    var bg = ctx.createRadialGradient(w / 2, h * 0.62, 20, w / 2, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#4c1d95');
    bg.addColorStop(0.55, '#1e1b4b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var bottles = (state.scene && state.scene.bottles) || [];
    var cx = w / 2;
    var cy = h * 0.64;

    // Swirl potion bottles into cauldron
    bottles.forEach(function (bt) {
      var spin = nowSec * (state.phase === 'running' ? 4.2 : 0.7);
      var shrink = state.phase === 'running' ? Math.max(0.15, 1 - t * 0.9) : 1;
      if (state.phase === 'done') return;
      var x = cx + Math.cos(bt.angle + spin) * bt.radX * shrink;
      var y = cy - 42 + Math.sin(bt.angle + spin) * bt.radY * shrink;
      drawPill(ctx, shortDisplayName(bt.s), x, y, bt.s.color, '#ffffff', Math.max(9.5, 12 * shrink));
    });

    // Cast iron cauldron body
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 92, 56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4b5563';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Glowing flames under & licking up around pot base
    for (var fi = -52; fi <= 52; fi += 26) {
      var fh = 24 + Math.sin(nowSec * 16 + fi) * 7;
      ctx.fillStyle = fi % 52 === 0 ? '#f97316' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx + fi - 13, cy + 94);
      ctx.quadraticCurveTo(cx + fi, cy + 94 - fh * 1.35, cx + fi + 13, cy + 94);
      ctx.fill();
    }
    // Wood logs
    ctx.fillStyle = '#78350f';
    ctx.fillRect(cx - 64, cy + 92, 128, 9);

    // Bubbling liquid glow inside rim
    var brewHue = state.phase === 'running' ? (nowSec * 160) % 360 : state.phase === 'done' ? 148 : 270;
    ctx.fillStyle = 'hsla(' + brewHue + ',85%,62%,0.95)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 16, 78, 22, 0, 0, Math.PI * 2); ctx.fill();

    // Bubbles rising above rim
    var bubbles = (state.scene && state.scene.bubbles) || [];
    bubbles.forEach(function (bb) {
      var lift = ((nowSec * bb.sp + bb.y) % 1) * (state.phase === 'running' ? 170 : 95);
      var bx = cx + (bb.x - 0.5) * 130;
      var by = cy - 18 - lift;
      ctx.fillStyle = 'hsla(' + ((brewHue + 40) % 360) + ',90%,75%,' + (1 - lift / 190).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(bx, by, bb.r * (state.phase === 'running' ? 1.3 : 0.8), 0, Math.PI * 2); ctx.fill();
    });

    // rim
    ctx.fillStyle = '#374151';
    ctx.beginPath(); ctx.ellipse(cx, cy - 16, 86, 26, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy - 16, 80, 22, 0, 0, Math.PI * 2); ctx.stroke();

    if (!bottles.length) {
      drawPill(ctx, 'ยังไม่มีรายชื่อนักเรียน', w / 2, h * 0.22, 'rgba(15,23,42,0.78)', '#fde68a', 14);
    }
  }

  function drawEmptyStageText(ctx, w, h, msg) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 18px Sarabun, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, w / 2, h / 2);
  }

  /* ======================== Render Loop ======================== */
  function syncCanvasSize() {
    var canvas = document.getElementById('rnd-canvas');
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var targetW = Math.round(rect.width * dpr);
    var targetH = Math.round(rect.height * dpr);
    state.cw = rect.width;
    state.ch = rect.height;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      state.scene = buildScene(state.mode, state.cw, state.ch);
    }
  }

  function drawFrame() {
    var canvas = document.getElementById('rnd-canvas');
    if (!canvas) return;
    if (canvas.width < 10 || canvas.height < 10) syncCanvasSize();
    if (canvas.width < 10 || canvas.height < 10) return;

    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var w = state.cw;
    var h = state.ch;

    if (!state.scene) state.scene = buildScene(state.mode, w, h);

    var now = performance.now();
    var nowSec = now / 1000;
    var t = 0;
    if (state.phase === 'running') {
      t = Math.min(1, (now - state.animStart) / state.animDuration);
      playTickSfx(state.mode, t);
      if (t >= 1) {
        finishSpin(w, h);
      }
    }

    if (state.mode === 'duck') renderDuck(ctx, w, h, t, nowSec);
    else if (state.mode === 'ufo') renderUfo(ctx, w, h, t, nowSec);
    else if (state.mode === 'claw') renderClaw(ctx, w, h, t, nowSec);
    else if (state.mode === 'siamsi') renderSiamsi(ctx, w, h, t, nowSec);
    else if (state.mode === 'balloon') renderBalloon(ctx, w, h, t, nowSec);
    else renderCauldron(ctx, w, h, t, nowSec);

    drawConfetti(ctx, w, h);
  }

  function startLoop() {
    if (state.rafId) return;
    function tick() {
      var panel = document.getElementById('tab-randomizer');
      if (panel && !panel.hidden) {
        drawFrame();
      }
      state.rafId = global.requestAnimationFrame(tick);
    }
    state.rafId = global.requestAnimationFrame(tick);
  }

  /* ======================== Game Actions ======================== */
  function startSpin() {
    if (state.phase === 'running') return;
    rebuildRoster();
    if (!state.pool.length) {
      if (state.noRepeat && state.allRoster.length > 0 && Object.keys(state.pickedKeys).length > 0) {
        setStatus('สุ่มครบทุกคนแล้วครับ! กด "รีเซ็ตที่สุ่มแล้ว" เพื่อเริ่มรอบใหม่');
      } else {
        setStatus('ยังไม่มีรายชื่อสำหรับสุ่มครับ — ลองเลือกห้องเรียนหรือพิมพ์รายชื่อเองด้านล่าง');
      }
      return;
    }

    state.groups = null;
    var n = Math.max(1, Math.min(state.pool.length, Number(state.pickCount) || 1));
    state.winners = shuffle(state.pool).slice(0, n);
    state.lastFortune = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
    state.phase = 'running';
    state.animStart = performance.now();
    state.animDuration = prefersReducedMotion() ? 650 : 3500;
    state.confetti = [];

    var canvas = document.getElementById('rnd-canvas');
    var rect = canvas ? canvas.getBoundingClientRect() : { width: 720, height: 420 };
    state.scene = buildScene(state.mode, Math.max(320, rect.width), Math.max(240, rect.height));

    hideWinnerOverlay();
    setStatus('กำลังลุ้น…');
    playStartSfx(state.mode);
    updateControlsDisabled();
  }

  function finishSpin(w, h) {
    state.phase = 'done';
    state.winners.forEach(function (win) {
      if (state.noRepeat) state.pickedKeys[win.key] = true;
    });
    spawnConfetti(w, h, 95);
    playWinSfx(state.mode);
    rebuildRoster();
    showWinnerOverlay();
    renderRosterDrawer();
    setStatus('สุ่มได้ ' + state.winners.map(shortDisplayName).join(', '));
    updateControlsDisabled();
  }

  function showWinnerOverlay() {
    var box = document.getElementById('rnd-winner-overlay');
    if (!box) return;
    var modeObj = MODES.find(function (m) { return m.id === state.mode; }) || MODES[0];
    var titleEl = document.getElementById('rnd-win-mode-lbl');
    var namesEl = document.getElementById('rnd-win-names');
    var fortuneEl = document.getElementById('rnd-win-fortune');
    if (titleEl) titleEl.textContent = modeObj.icon + ' ผู้โชคดีรอบนี้';
    if (namesEl) {
      namesEl.innerHTML = state.winners.map(function (w) {
        var meta = w.isCustom ? '' : (' <small>' + esc(w.classroom || '') + (w.student_no ? ' เลขที่ ' + w.student_no : '') + '</small>');
        return '<div class="rnd-win-chip">' + esc(fullDisplayName(w)) + meta + '</div>';
      }).join('');
    }
    if (fortuneEl) {
      fortuneEl.hidden = state.mode !== 'siamsi';
      fortuneEl.textContent = '✨ คำทำนาย: ' + state.lastFortune;
    }
    box.hidden = false;
  }

  function hideWinnerOverlay() {
    var box = document.getElementById('rnd-winner-overlay');
    if (box) box.hidden = true;
  }

  function setStatus(msg) {
    var el = document.getElementById('rnd-status');
    if (el) el.textContent = msg || '';
  }

  function updateControlsDisabled() {
    var btn = document.getElementById('rnd-btn-spin');
    if (btn) {
      btn.disabled = state.phase === 'running';
      btn.textContent = state.phase === 'running' ? '⏳ กำลังลุ้น…' : '▶ เริ่มสุ่ม (Space)';
    }
  }

  function splitIntoGroups() {
    rebuildRoster();
    var list = state.allRoster.filter(function (s) { return !state.excludedKeys[s.key]; });
    if (!list.length) {
      setStatus('ยังไม่มีรายชื่อสำหรับแบ่งกลุ่ม');
      return;
    }
    var g = Math.max(2, Math.min(8, Number(state.groupCount) || 3));
    var shuffled = shuffle(list);
    var buckets = Array.from({ length: g }, function () { return []; });
    shuffled.forEach(function (s, idx) {
      buckets[idx % g].push(s);
    });
    state.groups = buckets;
    renderGroupsOut();
    setStatus('แบ่งเป็น ' + g + ' กลุ่มเรียบร้อย (' + list.length + ' คน)');
  }

  function renderGroupsOut() {
    var wrap = document.getElementById('rnd-groups-out');
    if (!wrap) return;
    if (!state.groups || !state.groups.length) {
      wrap.innerHTML = '';
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    wrap.innerHTML = state.groups.map(function (grp, idx) {
      var col = PALETTE[(idx * 3) % PALETTE.length];
      return '<div class="rnd-group-card" style="border-top:4px solid ' + col + ';">'
        + '<strong>กลุ่มที่ ' + (idx + 1) + ' (' + grp.length + ' คน)</strong>'
        + '<ol>' + grp.map(function (s) { return '<li>' + esc(fullDisplayName(s)) + '</li>'; }).join('') + '</ol>'
        + '</div>';
    }).join('');
  }

  /* ======================== UI Rendering ======================== */
  function renderRoomOptions() {
    var sel = document.getElementById('rnd-room-sel');
    if (!sel) return;
    var rooms = getAvailableRooms();
    var opts = '<option value="ALL">ทุกชั้นที่กำลังเรียน</option>'
      + rooms.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('');
    sel.innerHTML = opts;
    if (state.classroom !== 'ALL' && rooms.indexOf(state.classroom) === -1) {
      state.classroom = 'ALL';
    }
    sel.value = state.classroom;
  }

  function renderModeTabs() {
    var wrap = document.getElementById('rnd-mode-bar');
    if (!wrap) return;
    wrap.innerHTML = MODES.map(function (m) {
      var active = m.id === state.mode;
      return '<button type="button" class="rnd-mode-btn' + (active ? ' active' : '') + '" data-rnd-mode="' + m.id + '"'
        + (active ? ' style="--mode-accent:' + m.accent + ';" aria-pressed="true"' : ' aria-pressed="false"') + '>'
        + '<span aria-hidden="true">' + m.icon + '</span> ' + esc(m.label) + '</button>';
    }).join('');
    wrap.querySelectorAll('[data-rnd-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.phase === 'running') return;
        state.mode = btn.dataset.rndMode;
        state.phase = 'idle';
        state.confetti = [];
        hideWinnerOverlay();
        savePrefs();
        var canvas = document.getElementById('rnd-canvas');
        var rect = canvas ? canvas.getBoundingClientRect() : { width: 720, height: 420 };
        state.scene = buildScene(state.mode, Math.max(320, rect.width), Math.max(240, rect.height));
        renderModeTabs();
        var hint = document.getElementById('rnd-mode-hint');
        var obj = MODES.find(function (x) { return x.id === state.mode; });
        if (hint && obj) hint.textContent = obj.hint;
      });
    });
  }

  function renderRosterDrawer() {
    var countEl = document.getElementById('rnd-pool-summary');
    var totalPresent = state.allRoster.filter(function (s) { return !state.excludedKeys[s.key]; }).length;
    var pickedCount = state.allRoster.filter(function (s) { return state.pickedKeys[s.key]; }).length;
    if (countEl) {
      countEl.textContent = 'รายชื่อผู้เข้าร่วม — พร้อมสุ่ม ' + state.pool.length + ' / ' + totalPresent + ' คน'
        + (pickedCount > 0 ? ' (สุ่มแล้ว ' + pickedCount + ' คน)' : '');
    }

    var chips = document.getElementById('rnd-roster-chips');
    if (chips) {
      if (!state.allRoster.length) {
        chips.innerHTML = '<p style="font-size:13px;color:var(--lg-ink-muted);">ยังไม่มีรายชื่อ — กด "โหลดข้อมูลตัวอย่าง" ด้านบน หรือเลือกโหมด "พิมพ์รายชื่อเอง"</p>';
      } else {
        chips.innerHTML = state.allRoster.map(function (s) {
          var off = !!state.excludedKeys[s.key];
          var picked = state.noRepeat && !!state.pickedKeys[s.key];
          return '<button type="button" class="rnd-stu-chip' + (off ? ' off' : '') + (picked ? ' picked' : '') + '" data-rnd-toggle="' + esc(s.key) + '" title="' + esc(fullDisplayName(s)) + '">'
            + (off ? '✕ ' : picked ? '✓ ' : '') + esc(shortDisplayName(s)) + '</button>';
        }).join('');
        chips.querySelectorAll('[data-rnd-toggle]').forEach(function (b) {
          b.addEventListener('click', function () {
            var k = b.dataset.rndToggle;
            if (state.excludedKeys[k]) delete state.excludedKeys[k];
            else state.excludedKeys[k] = true;
            rebuildRoster();
            state.scene = null;
            renderRosterDrawer();
          });
        });
      }
    }

    var customWrap = document.getElementById('rnd-custom-wrap');
    var roomSel = document.getElementById('rnd-room-sel');
    if (customWrap) customWrap.hidden = state.source !== 'custom';
    if (roomSel) roomSel.hidden = state.source === 'custom';
  }

  function refreshAll() {
    renderRoomOptions();
    rebuildRoster();
    syncCanvasSize();
    state.scene = null;
    renderModeTabs();
    renderRosterDrawer();
    renderGroupsOut();
    var hint = document.getElementById('rnd-mode-hint');
    var obj = MODES.find(function (x) { return x.id === state.mode; });
    if (hint && obj) hint.textContent = obj.hint;
    var soundBtn = document.getElementById('rnd-btn-sound');
    if (soundBtn) soundBtn.textContent = state.soundOn ? '🔊 เสียง' : '🔇 ปิดเสียง';
  }

  function toggleFullscreen() {
    var stage = document.getElementById('rnd-stage-shell');
    if (!stage) return;
    try {
      if (!document.fullscreenElement && stage.requestFullscreen) {
        stage.requestFullscreen().catch(function () {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    } catch (e) {}
  }

  function bindEvents() {
    var btnSpin = document.getElementById('rnd-btn-spin');
    if (btnSpin) btnSpin.addEventListener('click', startSpin);

    var btnAgain = document.getElementById('rnd-win-again');
    if (btnAgain) btnAgain.addEventListener('click', function () {
      hideWinnerOverlay();
      startSpin();
    });

    var btnCloseWin = document.getElementById('rnd-win-close');
    if (btnCloseWin) btnCloseWin.addEventListener('click', function () {
      hideWinnerOverlay();
      state.phase = 'idle';
      state.scene = null;
    });

    var roomSel = document.getElementById('rnd-room-sel');
    if (roomSel) roomSel.addEventListener('change', function () {
      state.classroom = roomSel.value;
      state.pickedKeys = {};
      state.excludedKeys = {};
      savePrefs();
      hideWinnerOverlay();
      state.phase = 'idle';
      rebuildRoster();
      state.scene = null;
      renderRosterDrawer();
    });

    var sourceSel = document.getElementById('rnd-source-sel');
    if (sourceSel) {
      sourceSel.value = state.source;
      sourceSel.addEventListener('change', function () {
        state.source = sourceSel.value;
        state.pickedKeys = {};
        state.excludedKeys = {};
        savePrefs();
        hideWinnerOverlay();
        state.phase = 'idle';
        rebuildRoster();
        state.scene = null;
        renderRosterDrawer();
      });
    }

    var customTa = document.getElementById('rnd-custom-text');
    if (customTa) {
      customTa.value = state.customText;
      customTa.addEventListener('input', function () {
        state.customText = customTa.value;
        savePrefs();
        rebuildRoster();
        state.scene = null;
        renderRosterDrawer();
      });
    }

    var pickSel = document.getElementById('rnd-pick-count');
    if (pickSel) {
      pickSel.value = String(state.pickCount);
      pickSel.addEventListener('change', function () {
        state.pickCount = Number(pickSel.value) || 1;
        savePrefs();
      });
    }

    var noRep = document.getElementById('rnd-no-repeat');
    if (noRep) {
      noRep.checked = state.noRepeat;
      noRep.addEventListener('change', function () {
        state.noRepeat = noRep.checked;
        savePrefs();
        rebuildRoster();
        state.scene = null;
        renderRosterDrawer();
      });
    }

    var btnResetPicked = document.getElementById('rnd-btn-reset-picked');
    if (btnResetPicked) btnResetPicked.addEventListener('click', function () {
      state.pickedKeys = {};
      hideWinnerOverlay();
      state.phase = 'idle';
      rebuildRoster();
      state.scene = null;
      renderRosterDrawer();
      setStatus('รีเซ็ตรายชื่อที่สุ่มแล้วเรียบร้อย');
    });

    var btnSound = document.getElementById('rnd-btn-sound');
    if (btnSound) btnSound.addEventListener('click', function () {
      state.soundOn = !state.soundOn;
      savePrefs();
      btnSound.textContent = state.soundOn ? '🔊 เสียง' : '🔇 ปิดเสียง';
      if (state.soundOn) playTone(660, 0.08, 'triangle', 0.07);
    });

    var btnFs = document.getElementById('rnd-btn-fs');
    if (btnFs) btnFs.addEventListener('click', toggleFullscreen);

    var grpCount = document.getElementById('rnd-group-count');
    if (grpCount) {
      grpCount.value = String(state.groupCount);
      grpCount.addEventListener('change', function () {
        state.groupCount = Number(grpCount.value) || 3;
        savePrefs();
      });
    }

    var btnSplit = document.getElementById('rnd-btn-split');
    if (btnSplit) btnSplit.addEventListener('click', splitIntoGroups);

    // Spacebar to spin, Escape to dismiss winner card
    document.addEventListener('keydown', function (ev) {
      var panel = document.getElementById('tab-randomizer');
      if (!panel || panel.hidden) return;
      if (ev.code === 'Escape') {
        var box = document.getElementById('rnd-winner-overlay');
        if (box && !box.hidden) {
          hideWinnerOverlay();
          state.phase = 'idle';
          state.scene = null;
        }
        return;
      }
      if (ev.code !== 'Space') return;
      var tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      ev.preventDefault();
      startSpin();
    });

    global.addEventListener('resize', syncCanvasSize);
    document.addEventListener('fullscreenchange', function () {
      setTimeout(syncCanvasSize, 80);
    });

    // Listen to central roster updates
    global.addEventListener('academic:statechange', function () {
      if (!state.initialized) return;
      renderRoomOptions();
      rebuildRoster();
      state.scene = null;
      renderRosterDrawer();
    });

    // Mobile shake support for Siam Si mode
    var lastShake = 0;
    global.addEventListener('devicemotion', function (ev) {
      if (state.mode !== 'siamsi' || state.phase === 'running') return;
      var panel = document.getElementById('tab-randomizer');
      if (!panel || panel.hidden) return;
      var acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      var mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
      if (mag > 32 && Date.now() - lastShake > 1500) {
        lastShake = Date.now();
        startSpin();
      }
    });
  }

  function init() {
    if (state.initialized) {
      refreshAll();
      return;
    }
    state.initialized = true;
    loadPrefs();
    bindEvents();
    refreshAll();
    startLoop();
  }

  global.AcademicRandomizer = {
    init: init,
    refresh: refreshAll,
    MODES: MODES
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
