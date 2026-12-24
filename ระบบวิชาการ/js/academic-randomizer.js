/* ============================================================================
   Student Randomizer Studio — 6 Interactive Classroom Modes (Upgraded Edition)
   Modes: duck | ufo | claw | siamsi | balloon | cauldron
   Strict CSP-safe (external script, no inline handlers).
   Pulls live student roster from AcademicAppBridge.getSnapshot().
   ============================================================================ */
(function (global) {
  'use strict';

  var ROOM_ORDER = ['อ.1', 'อ.2', 'อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];
  var STORAGE_KEY = 'banthachaom_acad_randomizer_v1';

  var MODES = [
    { id: 'duck', pack: 'classic', icon: '🦆', label: 'แข่งเรือเป็ด', accent: '#0284c7', hint: 'เป็ดยางล่องคลองท่าชะอม ติดเทอร์โบแซงกันเข้าซุ้มเส้นชัย!' },
    { id: 'ufo', pack: 'classic', icon: '🛸', label: 'จานบิน UFO', accent: '#10b981', hint: 'ยาน UFO กวาดลำแสงเหนือสนามโรงเรียน แล้วดูดผู้โชคดีลอยขึ้นยาน!' },
    { id: 'claw', pack: 'classic', icon: '🕹️', label: 'ตู้คีบกาชาปอง', accent: '#dc2626', hint: 'แขนคีบหย่อนลงตู้คีบแคปซูล 3 มิติ แล้วยกเปิดเผยชื่อผู้โชคดี!' },
    { id: 'siamsi', pack: 'classic', icon: '🎋', label: 'เขย่าเซียมซี', accent: '#b91c1c', hint: 'เขย่ากระบอกไม้ไผ่สีแดงทองจนไม้ติ้วเด้งออกพร้อมใบคำทำนาย!' },
    { id: 'balloon', pack: 'classic', icon: '🎈', label: 'ลูกโป่งลุ้นแตก', accent: '#db2777', hint: 'สูบลมลูกโป่งหน้าตาตื่นเต้นจนพองสุดขีด แล้วปัง! กระดาษโปรยกระจาย' },
    { id: 'cauldron', pack: 'classic', icon: '🧪', label: 'หม้อปรุงยาพ่อมด', accent: '#7c3aed', hint: 'ขวดน้ำยาหลอมรวมในหม้อเหล็กไฟลุก เดือดเปลี่ยนสีแล้วพ่นชื่อออกมา!' },
    // Wild & Unexpected Pack (6 modes)
    { id: 'breaking', pack: 'wild', icon: '📺', label: 'ข่าวด่วนฉุกเฉิน', accent: '#b91c1c', hint: 'รายการข่าวทีวีบุกห้องเรียน! แถบวิ่งสีแดงจับตาผู้ต้องสงสัยความรู้เต็มหัว' },
    { id: 'dog', pack: 'wild', icon: '🐕', label: 'หมาขโมยป้ายชื่อ', accent: '#d97706', hint: 'เริ่มเหมือนวงล้อธรรมดา… แต่อยู่ดีๆ เจ้าหมาตัวแสบวิ่งมางับป้ายชื่อหนีไป!' },
    { id: 'bsod', pack: 'wild', icon: '💻', label: 'จอฟ้าปลอม', accent: '#0078d7', hint: 'ลิสต์วิ่งปกติก่อนภาพกระตุกจอฟ้า ERROR 404 แล้วรีบูตชี้ตัว!' },
    { id: 'blackout', pack: 'wild', icon: '🔦', label: 'ไฟดับทั้งห้อง', accent: '#059669', hint: 'คลิก! จอดำมืดเห็นแต่ลูกตากะพริบ ไฟฉายอินฟราเรดส่องหาก่อนเปิดไฟ!' },
    { id: 'meteor', pack: 'wild', icon: '☄️', label: 'อุกกาบาตเด้งหัว', accent: '#ea580c', hint: 'อุกกาบาตพุ่งลงมาใส่คนแรก… แล้วเด้งดึ๋งกระเด็นไปตกใส่ผู้โชคดีตัวจริง!' },
    { id: 'ghost', pack: 'wild', icon: '👻', label: 'ผีผ้าห่มสลับร่าง', accent: '#4f46e5', hint: 'ผ้าขาวเจาะรูตาสลับที่กันไปมา ก่อนลมพัดปลิวทีละผืนเหลือตัวสุดท้าย!' }
  ];

  var NEWS_CHARGES = [
    'ข้อหา: นั่งเงียบแต่สมองแล่นผิดปกติ!',
    'ข้อหา: มีแนวโน้มตอบถูกสูงเกินไป!',
    'ข้อหา: แอบจดจำเนื้อหาเมื่อวานได้แม่น!',
    'ข้อหา: เพื่อนทั้งห้องกำลังลุ้นให้ตอบ!'
  ];

  var FORTUNES = [
    'ดวงรุ่งเรื่องการตอบคำถาม ตอบถูกได้เสียงปรบมือทั้งห้อง!',
    'วันนี้สมองแล่นเป็นพิเศษ พูดอะไรครูก็พยักหน้ายิ้ม!',
    'ออร่าความเป็นผู้นำจับ เตรียมโชว์สกิลให้เพื่อนทึ่ง!',
    'โชคดีระดับท็อป ตอบสั้นๆ ก็ได้ใจความ!',
    'พลังมิตรภาพมาเต็ม เพื่อนข้างๆ พร้อมกระซิบให้กำลังใจ!',
    'วันนี้ดาวเด่นประจำห้อง ออกมาแสดงฝีมือได้เลย!'
  ];

  var CHALLENGES = [
    'ตอบพร้อมยืนโพสท่าซูเปอร์ฮีโร่!',
    'พูดคำตอบด้วยน้ำเสียงผู้ประกาศข่าว!',
    'เลือกเพื่อน 1 คนช่วยใบ้ได้ 1 คำ!',
    'ทำเสียงหุ่นยนต์ก่อนเริ่มตอบคำถาม!',
    'ยิ้มหวานๆ มองกล้องแล้วตอบเสียงดังฟังชัด!',
    'ชูสองนิ้วแล้วตอบให้จบภายใน 10 วินาที!'
  ];

  var TWIST_POOL = ['normal', 'last', 'left', 'right', 'delegate', 'pair', 'shield', 'challenge'];

  var TWIST_LABELS = {
    normal: '🎯 ปกติ',
    mystery: '🎭 ซ่อนกติกา',
    last: '🐢 ช้าสุด / อันดับสุดท้าย',
    left: '⬅️ คนซ้าย / เลขที่ก่อนหน้า',
    right: '➡️ คนขวา / เลขที่ถัดไป',
    delegate: '🔄 รอดตัว! โอนสิทธิ์ให้เพื่อน',
    pair: '👯 แพ็กคู่ (ตัวจริง + ผู้ช่วย)',
    shield: '🛡️ โล่กันโดน (รอดตัว!)',
    challenge: '🎤 สุ่มภารกิจฮาๆ'
  };

  var PALETTE = [
    '#ef4444', '#f97316', '#f59e0b', '#eab308',
    '#84cc16', '#22c55e', '#10b981', '#14b8a6',
    '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
    '#8b5cf6', '#a855f7', '#d946ef', '#ec4899'
  ];

  var state = {
    mode: 'duck',
    modePack: 'classic',
    classroom: 'ALL',
    source: 'registry',
    customText: '',
    excludedKeys: {},
    pickedKeys: {},
    noRepeat: true,
    twistMode: 'normal',
    pickCount: 1,
    speedUnit: 'sec',
    speedMs: 8000,
    soundOn: true,
    enable3D: true,
    engine3DState: 'idle', // idle | loading | ready | failed
    scene3DDirty: true,
    seed3D: 0,
    cutscenePeakTimer: 0,
    groupCount: 3,
    groups: null,
    // runtime
    pool: [],
    allRoster: [],
    winners: [],
    decoyWinners: [],
    resolvedTwist: 'normal',
    twistNote: '',
    lastChallenge: '',
    lastCharge: '',
    lastFortune: '',
    phase: 'idle', // 'idle' | 'running' | 'reveal' | 'done'
    animStart: 0,
    animDuration: 6000,
    revealTimer: 0,
    rafId: 0,
    scene: null,
    confetti: [],
    cw: 720,
    ch: 405,
    audioCtx: null,
    lastSfxTime: 0,
    initialized: false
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
        if (MODES.some(function (m) { return m.id === saved.mode; })) {
          state.mode = saved.mode;
          var foundM = MODES.find(function (m) { return m.id === saved.mode; });
          if (foundM && foundM.pack) state.modePack = foundM.pack;
        }
        if (typeof saved.classroom === 'string') state.classroom = saved.classroom;
        if (saved.source === 'custom' || saved.source === 'registry') state.source = saved.source;
        if (typeof saved.customText === 'string') state.customText = saved.customText;
        if (typeof saved.noRepeat === 'boolean') state.noRepeat = saved.noRepeat;
        if (saved.twistMode && TWIST_LABELS[saved.twistMode]) state.twistMode = saved.twistMode;
        if (typeof saved.soundOn === 'boolean') state.soundOn = saved.soundOn;
        if (typeof saved.enable3D === 'boolean') state.enable3D = saved.enable3D;
        if (Number(saved.pickCount) >= 1 && Number(saved.pickCount) <= 10) state.pickCount = Number(saved.pickCount);
        if (saved.speedUnit === 'min' || saved.speedUnit === 'sec') state.speedUnit = saved.speedUnit;
        if (Number(saved.speedMs) >= 1000 && Number(saved.speedMs) <= 600000) state.speedMs = Number(saved.speedMs);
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
        twistMode: state.twistMode,
        soundOn: state.soundOn,
        enable3D: state.enable3D,
        pickCount: state.pickCount,
        speedUnit: state.speedUnit,
        speedMs: state.speedMs,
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
    return (prefix + first + (last ? ' ' + last : '')).trim() || String(student.name || student.school_student_number || '');
  }

  function studentKey(s) {
    if (s.isCustom) return 'c:' + s.key;
    return 'r:' + String(s.school_student_number || s.id || fullDisplayName(s));
  }

  function roomSortKey(room) {
    var r = String(room || '').trim();
    var idx = ROOM_ORDER.indexOf(r);
    return idx !== -1 ? idx : 999;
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
    var set = {};
    getSnapshotStudents().forEach(function (s) {
      var rm = String(s.classroom || '').trim();
      if (rm) set[rm] = true;
    });
    return Object.keys(set).sort(function (a, b) {
      var ka = roomSortKey(a), kb = roomSortKey(b);
      return ka !== kb ? ka - kb : a.localeCompare(b, 'th');
    });
  }

  function rebuildRoster() {
    if (state.source === 'custom') {
      var lines = String(state.customText || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      state.allRoster = lines.map(function (name, idx) {
        return { isCustom: true, key: idx + ':' + name, name: name, student_no: idx + 1, classroom: 'กำหนดเอง', color: PALETTE[idx % PALETTE.length] };
      });
    } else {
      var raw = getSnapshotStudents().filter(function (s) {
        return !state.classroom || state.classroom === 'ALL' || String(s.classroom || '').trim() === state.classroom;
      });
      raw.sort(function (a, b) {
        var ra = roomSortKey(a.classroom), rb = roomSortKey(b.classroom);
        if (ra !== rb) return ra - rb;
        var na = a.student_no != null && a.student_no !== '' ? Number(a.student_no) : 9999;
        var nb = b.student_no != null && b.student_no !== '' ? Number(b.student_no) : 9999;
        return na !== nb ? na - nb : String(a.first_name || '').localeCompare(String(b.first_name || ''), 'th');
      });
      state.allRoster = raw.map(function (s, idx) {
        return Object.assign({}, s, { key: studentKey(s), color: PALETTE[idx % PALETTE.length] });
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

  /* ======================== Web Audio API SFX ======================== */
  function ensureAudio() {
    if (!state.soundOn) return null;
    try {
      if (!state.audioCtx) {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        state.audioCtx = new AC();
      }
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(function () {});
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
    if (mode === 'duck') { playTone(980, 0.12, 'triangle', 0.09, 1480); setTimeout(function () { playTone(1240, 0.18, 'triangle', 0.08, 1680); }, 120); }
    else if (mode === 'ufo') { playTone(220, 0.4, 'sine', 0.08, 620); }
    else if (mode === 'claw') { playTone(320, 0.14, 'square', 0.04, 480); }
    else if (mode === 'siamsi') { playTone(560, 0.07, 'triangle', 0.09, 280); }
    else if (mode === 'balloon') { playTone(180, 0.14, 'sine', 0.07, 380); }
    else if (mode === 'cauldron') { playTone(180, 0.28, 'sine', 0.07, 460); }
    else if (mode === 'breaking') { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { playTone(f, 0.11, 'square', 0.04); }, i * 75); }); }
    else if (mode === 'blackout') { playTone(160, 0.06, 'square', 0.08, 70); }
    else if (mode === 'bsod') { playTone(440, 0.14, 'sawtooth', 0.04, 110); }
    else if (mode === 'dog') { playTone(420, 0.08, 'triangle', 0.07, 580); }
    else if (mode === 'meteor') { playTone(680, 0.3, 'sawtooth', 0.04, 240); }
    else if (mode === 'ghost') { playTone(520, 0.28, 'sine', 0.06, 360); }
  }

  function playTickSfx(mode, t) {
    if (!state.soundOn) return;
    var now = performance.now();
    var minGap = mode === 'siamsi' ? 120 : mode === 'balloon' ? Math.max(120, 480 - t * 360) : 240;
    if (now - state.lastSfxTime < minGap) return;
    state.lastSfxTime = now;
    if (mode === 'duck') playTone(580 + Math.random() * 260, 0.055, 'sine', 0.032, 920);
    else if (mode === 'ufo') playTone(300 + Math.sin(t * 22) * 190, 0.1, 'sine', 0.038);
    else if (mode === 'claw') playTone(220 + t * 110, 0.055, 'triangle', 0.032);
    else if (mode === 'siamsi') playTone(760 + Math.random() * 380, 0.045, 'triangle', 0.075, 310);
    else if (mode === 'balloon') playTone(210 + t * 470, 0.1, 'sine', 0.065, 330 + t * 530);
    else if (mode === 'cauldron') playTone(170 + Math.random() * 300, 0.085, 'sine', 0.05, 520 + Math.random() * 220);
    else if (mode === 'bsod' && t > 0.42 && t < 0.62) playNoiseBurst(0.08, 0.08);
    else if (mode === 'breaking') playTone(t > 0.72 ? 880 : 587, 0.05, 'triangle', 0.035);
    else if (mode === 'dog' && t > 0.58 && t < 0.85) playTone(380 + Math.random() * 140, 0.06, 'triangle', 0.06, 620);
    else if (mode === 'blackout') playTone(220 + Math.random() * 90, 0.04, 'sine', 0.025);
    else if (mode === 'meteor') playTone(620 - t * 320, 0.07, 'sine', 0.035);
    else if (mode === 'ghost') playTone(440 + Math.sin(t * 16) * 120, 0.09, 'sine', 0.03);
  }

  function playWinSfx(mode) {
    if (!state.soundOn) return;
    if (mode === 'balloon') playNoiseBurst(0.26, 0.2);
    [523.25, 659.25, 783.99, 1046.5].forEach(function (n, idx) {
      setTimeout(function () { playTone(n, 0.28, 'triangle', 0.085); }, idx * 95);
    });
  }

  function playTwistSfx() {
    if (!state.soundOn) return;
    [392, 466.16, 392, 783.99].forEach(function (n, idx) {
      setTimeout(function () { playTone(n, 0.16, 'sawtooth', 0.055); }, idx * 105);
    });
  }

  /* ======================== Confetti & Helpers ======================== */
  function spawnConfetti(w, h, count) {
    var out = [];
    for (var i = 0; i < (count || 110); i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 2.6 + Math.random() * 8.2;
      out.push({
        x: w * 0.5 + (Math.random() - 0.5) * 90,
        y: h * 0.42 + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.4,
        size: 5 + Math.random() * 8,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.26,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        shape: i % 3,
        alpha: 1
      });
    }
    state.confetti = out;
  }

  function drawConfetti(ctx, h) {
    if (!state.confetti.length) return;
    state.confetti.forEach(function (p) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.vx *= 0.992;
      p.rot += p.vr;
      p.alpha = Math.max(0, p.alpha - 0.0065);
      if (p.alpha <= 0 || p.y > h + 30) return;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 0) {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      } else if (p.shape === 1) {
        ctx.beginPath(); ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.55); ctx.lineTo(p.size * 0.5, p.size * 0.45); ctx.lineTo(-p.size * 0.5, p.size * 0.45);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    });
    state.confetti = state.confetti.filter(function (p) { return p.alpha > 0.01 && p.y <= h + 40; });
  }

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

  function drawPill(ctx, text, cx, cy, bg, fg, fontSize, borderCol) {
    ctx.save();
    ctx.font = '700 ' + (fontSize || 13) + 'px Sarabun, sans-serif';
    var tw = ctx.measureText(text).width;
    var pw = tw + 16;
    var ph = (fontSize || 13) + 10;
    ctx.shadowColor = 'rgba(15,23,42,0.28)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    roundRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    if (borderCol) {
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }

  function formatCountdown(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function drawProgressStrip(ctx, w, h, t) {
    if (state.phase !== 'running') return;
    var remMs = Math.max(0, (1 - t) * state.animDuration);
    // Subtle track
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    ctx.fillRect(0, h - 6, w, 6);
    var pGrad = ctx.createLinearGradient(0, 0, w, 0);
    pGrad.addColorStop(0, '#fbbf24');
    pGrad.addColorStop(0.55, '#f97316');
    pGrad.addColorStop(1, '#ef4444');
    ctx.fillStyle = pGrad;
    ctx.fillRect(0, h - 6, w * t, 6);
    // Countdown pill top-left (mm:ss when >= 60s, otherwise decimal seconds)
    var txt;
    if (state.animDuration >= 60000) {
      txt = '⏳ ' + formatCountdown(remMs) + ' / ' + formatCountdown(state.animDuration);
    } else {
      txt = '⏳ ' + Math.max(0.1, remMs / 1000).toFixed(1) + ' / ' + (state.animDuration / 1000).toFixed(0) + ' วิ';
    }
    drawPill(ctx, txt, state.animDuration >= 60000 ? 78 : 68, 24, 'rgba(15,23,42,0.74)', '#fef08a', 12, 'rgba(254,240,138,0.45)');
  }

  function drawTwistBanner(ctx, w) {
    if (!state.twistMode || state.twistMode === 'normal') return;
    var label = state.twistMode === 'mystery' ? '🎭 ซ่อนกติกา — ระวังหักมุม!' : (TWIST_LABELS[state.twistMode] || '');
    if (!label) return;
    drawPill(ctx, label, w / 2, 24, 'rgba(79,70,229,0.88)', '#fef08a', 11.5, '#c4b5fd');
  }

  function drawVignette(ctx, w, h, strength) {
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(15,23,42,' + (strength || 0.28) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function sampleDisplayRoster(maxCount) {
    var list = state.pool.length ? state.pool : state.allRoster;
    if (!list.length) return [];
    if (list.length <= maxCount) return list.slice();
    var wKeys = {};
    state.winners.forEach(function (w) { wKeys[w.key] = true; });
    var picked = list.filter(function (s) { return wKeys[s.key]; });
    var rest = shuffle(list.filter(function (s) { return !wKeys[s.key]; }));
    return shuffle(picked.concat(rest.slice(0, Math.max(0, maxCount - picked.length))));
  }

  function buildScene(mode, w, h) {
    var cast = sampleDisplayRoster(
      mode === 'duck' ? 10 :
      mode === 'balloon' ? 12 :
      mode === 'ufo' ? 10 :
      mode === 'claw' ? 18 :
      (mode === 'meteor' || mode === 'ghost' || mode === 'dog') ? 8 : 16
    );
    var winnerMap = {};
    state.winners.forEach(function (ww) { winnerMap[ww.key] = true; });

    if (mode === 'duck') {
      return {
        lilies: Array.from({ length: 8 }, function (_, i) {
          return { x: w * (0.08 + i * 0.12), y: i % 2 === 0 ? 34 : h - 34, r: 10 + (i % 3) * 3, flower: i % 3 === 0 };
        }),
        sparkles: Array.from({ length: 24 }, function () {
          return { x: Math.random() * w, y: 46 + Math.random() * (h - 92), p: Math.random() * 6.28 };
        }),
        racers: cast.map(function (s, idx) {
          var isWin = !!winnerMap[s.key];
          var isLastTwist = state.resolvedTwist === 'last';
          return {
            s: s,
            lane: idx,
            phase: Math.random() * 6.28,
            wobbleFreq: 3.4 + Math.random() * 2.1,
            surge1: 0.18 + Math.random() * 0.25,
            surge2: 0.50 + Math.random() * 0.26,
            surgeAmp: 0.045 + Math.random() * 0.06,
            targetFinish: isLastTwist
              ? (isWin ? 0.52 : (0.78 + Math.random() * 0.22))
              : (isWin ? 1.0 : (0.68 + Math.random() * 0.23)),
            isWin: isWin
          };
        })
      };
    }

    if (mode === 'ufo') {
      var cols = Math.max(1, cast.length);
      return {
        stars: Array.from({ length: 58 }, function () {
          return { x: Math.random() * w, y: Math.random() * h * 0.62, r: 0.8 + Math.random() * 2.2, p: Math.random() * 6.28 };
        }),
        kids: cast.map(function (s, idx) {
          return {
            s: s,
            baseX: w * (0.085 + (0.83 * idx) / Math.max(1, cols - 1 || 1)),
            y: h * 0.785,
            phase: Math.random() * 6.28,
            hair: ['#1e293b', '#3f2e21', '#451a03', '#1c1917'][idx % 4],
            isWin: !!winnerMap[s.key]
          };
        }),
        targetIdx: Math.max(0, cast.findIndex(function (s) { return !!winnerMap[s.key]; }))
      };
    }

    if (mode === 'claw') {
      var colsC = Math.max(4, Math.min(7, Math.ceil(Math.sqrt(Math.max(cast.length, 6) * 1.4))));
      var boxW = Math.min(w * 0.76, 610);
      var boxX = (w - boxW) / 2;
      var boxBottom = h * 0.86;
      var radius = Math.max(21, Math.min(31, boxW / (colsC * 2.32)));
      var balls = cast.map(function (s, idx) {
        var row = Math.floor(idx / colsC);
        var col = idx % colsC;
        var rowOffset = (row % 2) * (radius * 0.65);
        var bx = boxX + radius * 1.2 + col * ((boxW - radius * 2.4) / Math.max(1, colsC - 1)) + rowOffset * 0.28;
        bx = Math.max(boxX + radius + 8, Math.min(boxX + boxW - radius - 8, bx));
        var by = boxBottom - radius - 6 - row * (radius * 1.6);
        return { s: s, x: bx, y: by, baseX: bx, baseY: by, r: radius, isWin: !!winnerMap[s.key] };
      });
      var winBall = balls.find(function (b) { return b.isWin; }) || balls[0];
      return { balls: balls, winBall: winBall, boxX: boxX, boxW: boxW, boxBottom: boxBottom };
    }

    if (mode === 'siamsi') {
      return {
        dust: Array.from({ length: 30 }, function () {
          return { x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.4, sp: 8 + Math.random() * 14, p: Math.random() * 6.28 };
        }),
        sticks: Array.from({ length: 20 }, function (_, idx) {
          return { idx: idx, angle: ((idx / 19) - 0.5) * 0.62, height: 112 + (idx % 5) * 9, isWin: idx === 10 };
        })
      };
    }

    if (mode === 'balloon') {
      var count = Math.max(1, cast.length);
      var rows = count > 6 ? 2 : 1;
      var perRow = Math.ceil(count / rows);
      return {
        clouds: Array.from({ length: 5 }, function (_, i) {
          return { x: w * (0.1 + i * 0.22), y: h * (0.18 + (i % 2) * 0.14), s: 0.7 + (i % 3) * 0.25, sp: 6 + i * 2 };
        }),
        balloons: cast.map(function (s, idx) {
          var row = Math.floor(idx / perRow);
          var col = idx % perRow;
          var inRow = row === rows - 1 ? count - row * perRow : perRow;
          var bx = inRow === 1 ? w * 0.5 : w * (0.13 + (0.74 * col) / Math.max(1, inRow - 1));
          var by = rows === 1 ? h * 0.49 : (row === 0 ? h * 0.35 : h * 0.65);
          return { s: s, x: bx, y: by, phase: Math.random() * 6.28, isWin: !!winnerMap[s.key] };
        })
      };
    }

    return {
      runes: Array.from({ length: 18 }, function () {
        return { x: Math.random() * w, y: Math.random() * h * 0.78, sp: 10 + Math.random() * 14, p: Math.random() * 6.28 };
      }),
      cast: cast,
      decoy: cast.find(function (s) { return !winnerMap[s.key]; }) || cast[0],
      winner: state.winners[0] || cast[0],
      eyes: cast.slice(0, 12).map(function (s, i) {
        return { s: s, x: w * (0.1 + (0.8 * (i % 6)) / 5), y: h * (i < 6 ? 0.36 : 0.66), ph: Math.random() * 6.28, isWin: !!winnerMap[s.key] };
      }),
      bottles: cast.map(function (s, idx) {
        return {
          s: s,
          angle: (idx / Math.max(1, cast.length)) * Math.PI * 2,
          radX: Math.min(w * 0.37, 275),
          radY: Math.min(h * 0.21, 98),
          isWin: !!winnerMap[s.key]
        };
      }),
      bubbles: Array.from({ length: 28 }, function () {
        return { x: Math.random(), y: Math.random(), r: 5 + Math.random() * 15, sp: 0.38 + Math.random() * 0.85 };
      })
    };
  }

  /* ======================== 1. DUCK RACE ======================== */
  function renderDuck(ctx, w, h, t, nowSec) {
    // Sunlit turquoise river gradient
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0369a1');
    grad.addColorStop(0.18, '#0284c7');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(0.82, '#0284c7');
    grad.addColorStop(1, '#0369a1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Shimmering sunlight rays across canal
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (var sr = 0; sr < 4; sr++) {
      var sx = ((nowSec * 30 + sr * w * 0.28) % (w + 180)) - 120;
      ctx.beginPath();
      ctx.moveTo(sx, 0); ctx.lineTo(sx + 70, 0); ctx.lineTo(sx + 10, h); ctx.lineTo(sx - 60, h);
      ctx.closePath(); ctx.fill();
    }

    // Lush layered canal banks
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, 21);
    ctx.fillRect(0, h - 21, w, 21);
    for (var gx = 8; gx < w; gx += 34) {
      ctx.fillStyle = gx % 68 === 0 ? '#22c55e' : '#16a34a';
      ctx.beginPath(); ctx.arc(gx, 24, 11, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(gx + 16, h - 24, 11, 0, Math.PI * 2); ctx.fill();
    }

    // Water ripples
    ctx.strokeStyle = 'rgba(224,242,254,0.28)';
    ctx.lineWidth = 2;
    for (var ry = 48; ry < h - 38; ry += 34) {
      var off = (nowSec * (state.phase === 'running' ? 145 : 75) + ry * 3) % 160;
      for (var rx = -off; rx < w + 160; rx += 160) {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + 28, ry - 5, rx + 56, ry);
        ctx.stroke();
      }
    }

    // Lily pads & pink lotus flowers
    ((state.scene && state.scene.lilies) || []).forEach(function (lp) {
      ctx.save();
      ctx.translate(lp.x, lp.y);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, lp.r, 0.3, Math.PI * 2 - 0.3);
      ctx.closePath();
      ctx.fill();
      if (lp.flower) {
        ctx.fillStyle = '#f472b6';
        for (var p = 0; p < 5; p++) {
          ctx.beginPath();
          ctx.ellipse(Math.cos(p * 1.25) * 4, Math.sin(p * 1.25) * 4, 4, 2.5, p * 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fde047';
        ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    // Water sparkles
    ((state.scene && state.scene.sparkles) || []).forEach(function (sp) {
      var al = 0.25 + Math.sin(nowSec * 4 + sp.p) * 0.25;
      ctx.fillStyle = 'rgba(255,255,255,' + al.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 2, 0, Math.PI * 2); ctx.fill();
    });

    // Checkered Finish Line Arch
    var finishX = w - 68;
    for (var fy = 26; fy < h - 26; fy += 16) {
      var idxF = Math.floor((fy - 26) / 16);
      ctx.fillStyle = idxF % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(finishX, fy, 12, Math.min(16, h - 26 - fy));
    }
    drawPill(ctx, '🏁 เส้นชัย', finishX + 4, 15, '#fef08a', '#713f12', 11.5, '#eab308');

    var racers = (state.scene && state.scene.racers) || [];
    if (!racers.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน — เลือกห้องเรียนหรือเพิ่มชื่อด้านล่าง');
      return;
    }

    var startX = Math.min(134, Math.max(90, w * 0.25));
    var span = Math.max(80, finishX - startX - 24);
    var topY = 48;
    var laneH = (h - 90) / Math.max(1, racers.length);

    racers.forEach(function (r, idx) {
      var baseY = topY + laneH * idx + laneH / 2;
      // Lane buoy line
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.moveTo(16, topY + laneH * (idx + 1));
      ctx.lineTo(finishX - 4, topY + laneH * (idx + 1));
      ctx.stroke();
      ctx.setLineDash([]);

      var progress = 0;
      var boosting = false;
      if (state.phase === 'idle') {
        progress = 0.02 + Math.sin(nowSec * 2.1 + r.phase) * 0.012;
      } else if (state.phase === 'running') {
        var ease = t * t * (3 - 2 * t);
        var w1 = Math.sin((t - r.surge1) * Math.PI * 3.8) * r.surgeAmp * (1 - t * 0.6);
        var w2 = Math.cos((t - r.surge2) * Math.PI * 3.2) * r.surgeAmp * 0.85 * (1 - t * 0.4);
        progress = Math.max(0.01, Math.min(1.01, ease * r.targetFinish + w1 + w2));
        boosting = (w1 + w2) > 0.04;
        if (r.isWin && t > 0.68 && state.resolvedTwist !== 'last') {
          var finishEase = (t - 0.68) / 0.32;
          progress = Math.max(progress, 0.72 + finishEase * 0.31);
          boosting = true;
        }
      } else {
        progress = state.resolvedTwist === 'last' ? r.targetFinish : (r.isWin ? 1.03 : r.targetFinish);
      }

      var dx = startX + span * progress;
      var dy = baseY + Math.sin(nowSec * r.wobbleFreq + r.phase) * 3.5;

      // V-shaped water wake + bubbles
      ctx.strokeStyle = boosting ? 'rgba(254,240,138,0.82)' : 'rgba(255,255,255,0.48)';
      ctx.lineWidth = boosting ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(dx - 8, dy + 4); ctx.lineTo(dx - 34, dy - 7);
      ctx.moveTo(dx - 8, dy + 6); ctx.lineTo(dx - 34, dy + 15);
      ctx.stroke();

      // Detailed 3D-shaded Rubber Duck
      var size = Math.max(0.76, Math.min(1.22, laneH / 33));
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(size, size);
      // water shadow
      ctx.fillStyle = 'rgba(3,105,161,0.45)';
      ctx.beginPath(); ctx.ellipse(0, 10, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      // body radial gradient
      var dGrad = ctx.createRadialGradient(-4, -2, 3, 0, 4, 18);
      dGrad.addColorStop(0, '#fef08a');
      dGrad.addColorStop(0.6, '#facc15');
      dGrad.addColorStop(1, '#ca8a04');
      ctx.fillStyle = dGrad;
      ctx.beginPath(); ctx.ellipse(0, 4, 16, 10.5, 0, 0, Math.PI * 2); ctx.fill();
      // tail curl
      ctx.beginPath(); ctx.moveTo(-13, 1); ctx.quadraticCurveTo(-20, -6, -15, -8); ctx.quadraticCurveTo(-10, -3, -9, 2); ctx.fill();
      // wing
      ctx.fillStyle = '#eab308';
      ctx.beginPath(); ctx.ellipse(-2, 4.5, 7.5, 4.8, -0.18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 1; ctx.stroke();
      // head
      var hGrad = ctx.createRadialGradient(8, -11, 2, 10, -7, 10);
      hGrad.addColorStop(0, '#fef9c3');
      hGrad.addColorStop(0.6, '#facc15');
      hGrad.addColorStop(1, '#ca8a04');
      ctx.fillStyle = hGrad;
      ctx.beginPath(); ctx.arc(10, -7, 9, 0, Math.PI * 2); ctx.fill();
      // rosy cheek
      ctx.fillStyle = 'rgba(244,114,182,0.5)';
      ctx.beginPath(); ctx.ellipse(12, -4.5, 2.5, 1.4, 0, 0, Math.PI * 2); ctx.fill();
      // glossy eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(13.2, -9, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(13.9, -9.7, 0.7, 0, Math.PI * 2); ctx.fill();
      // orange beak
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.moveTo(17.5, -7.2); ctx.lineTo(26, -4.5); ctx.lineTo(17.5, -1.8); ctx.closePath(); ctx.fill();
      // racer bandana
      ctx.fillStyle = r.s.color;
      ctx.fillRect(2.5, -0.8, 14, 3.6);
      // glossy top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(8, -12, 3.5, 1.6, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Name pennant cleanly left of duck
      var label = shortDisplayName(r.s);
      var isWinDone = r.isWin && (state.phase === 'done' || state.phase === 'reveal');
      var fz = Math.max(10.5, Math.min(13, laneH * 0.34));
      ctx.save();
      ctx.font = '700 ' + fz + 'px Sarabun, sans-serif';
      var pw = ctx.measureText(label).width + 16;
      var pillCx = Math.max(pw / 2 + 8, dx - 28 - pw / 2);
      ctx.restore();
      drawPill(ctx, label, pillCx, dy - 1, isWinDone ? '#fef08a' : 'rgba(15,23,42,0.8)', isWinDone ? '#713f12' : '#f8fafc', fz, isWinDone ? '#f59e0b' : null);
    });

    drawVignette(ctx, w, h, 0.16);
  }

  /* ======================== 2. UFO ABDUCTION ======================== */
  function renderUfo(ctx, w, h, t, nowSec) {
    // Rich nebula twilight sky
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070b1a');
    sky.addColorStop(0.45, '#1e1b4b');
    sky.addColorStop(0.76, '#312e81');
    sky.addColorStop(1, '#064e3b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Nebula glow
    var neb = ctx.createRadialGradient(w * 0.35, h * 0.25, 12, w * 0.35, h * 0.25, w * 0.42);
    neb.addColorStop(0, 'rgba(52,211,153,0.16)');
    neb.addColorStop(1, 'rgba(52,211,153,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars
    ((state.scene && state.scene.stars) || []).forEach(function (st) {
      var al = 0.35 + Math.sin(nowSec * 3.2 + st.p) * 0.45;
      ctx.fillStyle = 'rgba(255,255,245,' + al.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    });

    // Glowing crescent moon
    ctx.save();
    ctx.shadowColor = '#fef3c7'; ctx.shadowBlur = 22;
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath(); ctx.arc(w - 78, 60, 28, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#121536';
    ctx.beginPath(); ctx.arc(w - 66, 52, 24, 0, Math.PI * 2); ctx.fill();

    // Rolling hills
    ctx.fillStyle = '#0f2f2b';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.quadraticCurveTo(w * 0.25, h * 0.64, w * 0.52, h * 0.76);
    ctx.quadraticCurveTo(w * 0.78, h * 0.66, w, h * 0.78);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fill();

    // School building silhouette with warm glowing windows
    var sbX = w * 0.06, sbY = h * 0.66;
    ctx.fillStyle = '#07221d';
    ctx.fillRect(sbX, sbY, 118, h * 0.13);
    ctx.beginPath(); ctx.moveTo(sbX - 10, sbY); ctx.lineTo(sbX + 59, sbY - 26); ctx.lineTo(sbX + 128, sbY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde68a';
    for (var wx = 0; wx < 4; wx++) {
      ctx.fillRect(sbX + 12 + wx * 26, sbY + 12, 16, 14);
    }
    // Lawn ground
    var gGrad = ctx.createLinearGradient(0, h * 0.77, 0, h);
    gGrad.addColorStop(0, '#047857');
    gGrad.addColorStop(1, '#022c22');
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);

    var kids = (state.scene && state.scene.kids) || [];
    if (!kids.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน');
      return;
    }

    var targetKid = kids[state.scene.targetIdx] || kids[0];
    var ufoX = w * 0.5;
    var ufoY = h * 0.22 + Math.sin(nowSec * 2.6) * 7;
    var beamOn = false;

    if (state.phase === 'idle') {
      ufoX = w * 0.5 + Math.sin(nowSec * 0.75) * (w * 0.28);
    } else if (state.phase === 'running') {
      if (t < 0.72) {
        var sweep = Math.sin(t * Math.PI * 5.6) * Math.cos(t * 2.2);
        ufoX = w * 0.5 + sweep * (w * 0.37);
        beamOn = t > 0.12;
      } else {
        var lockT = Math.min(1, (t - 0.72) / 0.14);
        ufoX = w * 0.5 + (targetKid.baseX - w * 0.5) * lockT;
        beamOn = true;
      }
    } else {
      ufoX = targetKid.baseX;
      beamOn = true;
    }

    // Volumetric multi-layer tractor beam
    if (beamOn) {
      var bGrad = ctx.createLinearGradient(ufoX, ufoY + 14, ufoX, h * 0.88);
      bGrad.addColorStop(0, 'rgba(110,231,183,0.72)');
      bGrad.addColorStop(0.5, 'rgba(52,211,153,0.34)');
      bGrad.addColorStop(1, 'rgba(16,185,129,0.05)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(ufoX - 30, ufoY + 14);
      ctx.lineTo(ufoX + 30, ufoY + 14);
      ctx.lineTo(ufoX + 86, h * 0.88);
      ctx.lineTo(ufoX - 86, h * 0.88);
      ctx.closePath();
      ctx.fill();
      // Rising scan rings
      ctx.strokeStyle = 'rgba(167,243,208,0.65)';
      ctx.lineWidth = 2;
      for (var ri = 0; ri < 3; ri++) {
        var rp = ((nowSec * 1.4 + ri * 0.33) % 1);
        var ry = h * 0.85 - rp * (h * 0.6);
        var rr = 66 * (1 - rp * 0.55);
        ctx.globalAlpha = 1 - rp;
        ctx.beginPath(); ctx.ellipse(ufoX, ry, rr, 10, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Cute chibi kids
    kids.forEach(function (k) {
      var lifting = (k.isWin && state.phase === 'running' && t > 0.78);
      var lifted = (k.isWin && (state.phase === 'reveal' || state.phase === 'done'));
      var lift = lifting ? Math.min(1, (t - 0.78) / 0.22) * (h * 0.42) : (lifted ? h * 0.36 + Math.sin(nowSec * 3) * 8 : 0);
      var kx = k.baseX + (lift > 0 ? Math.sin(nowSec * 7) * 6 : Math.sin(nowSec * 2 + k.phase) * 3.5);
      var ky = k.y - lift;
      var scared = beamOn && Math.abs(ufoX - k.baseX) < 70 && !lift;

      ctx.save();
      ctx.translate(kx, ky);
      if (lift > 0) ctx.rotate(Math.sin(nowSec * 5) * 0.16);
      // Shirt body
      ctx.fillStyle = k.s.color;
      roundRect(ctx, -11, -2, 22, 22, 7);
      ctx.fill();
      // White collar
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(0, 4); ctx.lineTo(6, -2); ctx.closePath(); ctx.fill();
      // Head
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(0, -12, 11.5, 0, Math.PI * 2); ctx.fill();
      // Hair cap
      ctx.fillStyle = k.hair;
      ctx.beginPath(); ctx.arc(0, -14, 11.5, Math.PI, 0); ctx.fill();
      // Cheeks
      ctx.fillStyle = 'rgba(244,114,182,0.45)';
      ctx.beginPath(); ctx.arc(-6, -9, 2.2, 0, Math.PI * 2); ctx.arc(6, -9, 2.2, 0, Math.PI * 2); ctx.fill();
      // Eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-4, -12, 1.8, 0, Math.PI * 2); ctx.arc(4, -12, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      if (scared) {
        drawPill(ctx, '!', kx, ky - 36, '#fef08a', '#b91c1c', 12, '#ef4444');
      }
      drawPill(ctx, shortDisplayName(k.s), kx, ky + 33, lift > 0 ? '#6ee7b7' : 'rgba(15,23,42,0.8)', lift > 0 ? '#064e3b' : '#f8fafc', 11, lift > 0 ? '#10b981' : null);
    });

    // Sleek Chrome UFO Saucer with cute alien pilot
    ctx.save();
    ctx.translate(ufoX, ufoY);
    // dome glow
    ctx.shadowColor = '#34d399'; ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(167,243,208,0.85)';
    ctx.beginPath(); ctx.arc(0, -8, 30, Math.PI, 0); ctx.fill();
    ctx.shadowBlur = 0;
    // tiny green alien silhouette inside dome
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(0, -18, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(-3, -18, 2, 3, -0.3, 0, Math.PI * 2); ctx.ellipse(3, -18, 2, 3, 0.3, 0, Math.PI * 2); ctx.fill();
    // saucer body metallic gradient
    var uGrad = ctx.createLinearGradient(0, -10, 0, 14);
    uGrad.addColorStop(0, '#f1f5f9');
    uGrad.addColorStop(0.5, '#94a3b8');
    uGrad.addColorStop(1, '#334155');
    ctx.fillStyle = uGrad;
    ctx.beginPath(); ctx.ellipse(0, 0, 62, 18, 0, 0, Math.PI * 2); ctx.fill();
    // bottom emitter
    ctx.fillStyle = '#065f46';
    ctx.beginPath(); ctx.ellipse(0, 7, 36, 8, 0, 0, Math.PI * 2); ctx.fill();
    // blinking ring lights
    for (var li = -42; li <= 42; li += 21) {
      var glow = (Math.floor(nowSec * 9) + li) % 2 === 0;
      ctx.fillStyle = glow ? '#34d399' : '#facc15';
      ctx.beginPath(); ctx.arc(li, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* ======================== 3. CLAW MACHINE ======================== */
  function renderClaw(ctx, w, h, t, nowSec) {
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#b91c1c');
    bg.addColorStop(0.5, '#7f1d1d');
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
    var top = 50;

    // Illuminated marquee header
    drawPill(ctx, '✨ ตู้คีบกาชาปอง ท่าชะอม ✨', w / 2, 26, '#fef3c7', '#991b1b', 14.5, '#fbbf24');

    // Interior deep teal backdrop gradient
    var inGrad = ctx.createLinearGradient(0, top, 0, bottom);
    inGrad.addColorStop(0, '#115e59');
    inGrad.addColorStop(1, '#042f2e');
    ctx.fillStyle = inGrad;
    roundRect(ctx, bx, top, bw, bottom - top, 14);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Side bulb lights along cabinet frame
    for (var ly = top + 20; ly < bottom - 16; ly += 32) {
      var lit = (Math.floor(nowSec * 6) + Math.floor(ly / 32)) % 2 === 0;
      ctx.fillStyle = lit ? '#fef08a' : '#f59e0b';
      ctx.beginPath(); ctx.arc(bx - 12, ly, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + bw + 12, ly, 4, 0, Math.PI * 2); ctx.fill();
    }

    // Rail
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx + 8, top + 12, bw - 16, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(bx + 8, top + 17, bw - 16, 3);

    var winBall = state.scene.winBall;
    var clawX = w / 2;
    var clawY = top + 36;
    var grabbed = false;

    if (state.phase === 'idle') {
      clawX = w / 2 + Math.sin(nowSec * 1.2) * (bw * 0.25);
    } else if (state.phase === 'running') {
      if (t < 0.36) {
        var pt = t / 0.36;
        clawX = bx + bw * 0.2 + Math.sin(pt * Math.PI * 3.1) * bw * 0.28 + pt * (winBall.baseX - (bx + bw * 0.5));
        clawX = Math.max(bx + 36, Math.min(bx + bw - 36, clawX));
      } else if (t < 0.58) {
        clawX = winBall.baseX;
        clawY = top + 36 + ((t - 0.36) / 0.22) * (winBall.baseY - top - 52);
      } else if (t < 0.84) {
        grabbed = true;
        clawX = winBall.baseX;
        clawY = winBall.baseY - 16 - ((t - 0.58) / 0.26) * (winBall.baseY - top - 78);
      } else {
        grabbed = true;
        var mt = (t - 0.84) / 0.16;
        clawX = winBall.baseX + (w / 2 - winBall.baseX) * mt;
        clawY = top + 62 + mt * 12;
      }
    } else {
      grabbed = true;
      clawX = w / 2;
      clawY = h * 0.42;
    }

    function drawClawArm() {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(clawX, top + 16); ctx.lineTo(clawX, clawY - 12); ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      roundRect(ctx, clawX - 14, clawY - 18, 28, 16, 4); ctx.fill();
      // status LED
      ctx.fillStyle = grabbed ? '#22c55e' : '#ef4444';
      ctx.beginPath(); ctx.arc(clawX, clawY - 10, 3.2, 0, Math.PI * 2); ctx.fill();
      var spread = grabbed ? 14 : 27;
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(clawX - 8, clawY - 3); ctx.lineTo(clawX - spread, clawY + 19); ctx.lineTo(clawX - spread * 0.52, clawY + 35);
      ctx.moveTo(clawX + 8, clawY - 3); ctx.lineTo(clawX + spread, clawY + 19); ctx.lineTo(clawX + spread * 0.52, clawY + 35);
      ctx.stroke();
    }

    var isReveal = state.phase === 'reveal' || state.phase === 'done';
    if (isReveal) drawClawArm();

    var ordered = state.scene.balls.slice().sort(function (a, b) {
      return (a.isWin ? 1 : 0) - (b.isWin ? 1 : 0);
    });
    ordered.forEach(function (b) {
      var x = b.baseX;
      var y = b.baseY;
      if (b.isWin && grabbed) {
        x = clawX; y = clawY + b.r * 0.88;
      } else if (state.phase === 'running' && t > 0.45 && t < 0.72) {
        x += Math.sin(nowSec * 16 + b.baseX) * 1.8;
      }
      ctx.save();
      ctx.translate(x, y);
      if (b.isWin && isReveal) {
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 28;
        ctx.scale(1.75, 1.75);
      }
      // 3D sphere shading bottom half
      var botGrad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 2, 0, 0, b.r);
      botGrad.addColorStop(0, '#ffffff');
      botGrad.addColorStop(1, '#e2e8f0');
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = botGrad; ctx.fill();
      // top colored cap
      ctx.beginPath(); ctx.arc(0, 0, b.r, Math.PI, 0);
      ctx.fillStyle = b.s.color; ctx.fill();
      // seam
      ctx.strokeStyle = 'rgba(15,23,42,0.32)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-b.r, 0); ctx.lineTo(b.r, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      // glossy reflection
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(-b.r * 0.36, -b.r * 0.4, b.r * 0.24, b.r * 0.13, -0.55, 0, Math.PI * 2); ctx.fill();
      // name
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 ' + Math.max(9.5, b.r * 0.42) + 'px Sarabun, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(b.s.first_name || b.s.name || '').slice(0, 6), 0, b.r * 0.36);
      ctx.restore();
    });

    if (!isReveal) drawClawArm();

    // Diagonal glass glare
    ctx.fillStyle = 'rgba(255,255,255,0.065)';
    ctx.beginPath();
    ctx.moveTo(bx + 18, top + 6); ctx.lineTo(bx + 96, top + 6); ctx.lineTo(bx + 18, bottom - 6); ctx.closePath();
    ctx.fill();

    // Chute label at bottom
    drawPill(ctx, 'รับรางวัล', w / 2, h - 18, '#fbbf24', '#7f1d1d', 11.5);
  }

  /* ======================== 4. THAI SIAM SI ======================== */
  function renderSiamsi(ctx, w, h, t, nowSec) {
    var bg = ctx.createRadialGradient(w / 2, h * 0.48, 20, w / 2, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#dc2626');
    bg.addColorStop(0.55, '#991b1b');
    bg.addColorStop(1, '#3f0707');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle rotating golden sunburst rays
    ctx.save();
    ctx.translate(w / 2, h * 0.5);
    ctx.rotate(nowSec * 0.08);
    ctx.fillStyle = 'rgba(251,191,36,0.08)';
    for (var ray = 0; ray < 12; ray++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-24, -w * 0.7); ctx.lineTo(24, -w * 0.7); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Swaying lanterns
    [w * 0.14, w * 0.86].forEach(function (lx, i) {
      var sw = Math.sin(nowSec * 1.6 + i * 2) * 0.08;
      ctx.save();
      ctx.translate(lx, 0);
      ctx.rotate(sw);
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 26); ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.ellipse(0, 48, 20, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-10, 24, 20, 5); ctx.fillRect(-8, 70, 16, 4);
      ctx.fillRect(-1, 74, 2, 16);
      ctx.restore();
    });

    // Floating gold dust
    ((state.scene && state.scene.dust) || []).forEach(function (d) {
      var dy = (d.y - nowSec * d.sp) % h;
      if (dy < 0) dy += h;
      var al = 0.25 + Math.sin(nowSec * 3 + d.p) * 0.2;
      ctx.fillStyle = 'rgba(253,224,71,' + al.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(d.x, dy, d.r, 0, Math.PI * 2); ctx.fill();
    });

    // Decorative gold halo rings
    ctx.strokeStyle = 'rgba(251,191,36,0.38)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w / 2, h * 0.54, Math.min(w, h) * 0.36, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([10, 10]);
    ctx.beginPath(); ctx.arc(w / 2, h * 0.54, Math.min(w, h) * 0.41, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    var shakeX = 0, shakeY = 0, tilt = 0;
    if (state.phase === 'running' && t < 0.72) {
      var intensity = Math.sin((t / 0.72) * Math.PI);
      shakeX = Math.sin(nowSec * 38) * 16 * intensity;
      shakeY = Math.abs(Math.cos(nowSec * 34)) * -20 * intensity;
      tilt = Math.sin(nowSec * 28) * 0.24 * intensity;
    }

    var cx = w / 2 + shakeX;
    var cy = h * 0.64 + shakeY;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    ((state.scene && state.scene.sticks) || []).forEach(function (st) {
      var pop = 0;
      if (st.isWin && state.phase === 'running') {
        if (t > 0.42 && t <= 0.76) pop = ((t - 0.42) / 0.34) * 62;
        else if (t > 0.76) pop = 62 + ((t - 0.76) / 0.24) * 96;
      } else if (st.isWin && (state.phase === 'reveal' || state.phase === 'done')) {
        pop = 142;
      } else if (state.phase === 'running' && t < 0.72) {
        pop = Math.sin(nowSec * 32 + st.idx) * 11;
      }
      ctx.save();
      ctx.rotate(st.angle);
      if (st.isWin && pop > 45) {
        ctx.shadowColor = '#fde047'; ctx.shadowBlur = 18;
      }
      ctx.fillStyle = st.isWin && pop > 45 ? '#fef08a' : '#f5deb3';
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.2;
      roundRect(ctx, -6, -st.height - pop, 12, st.height, 4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-6, -st.height - pop, 12, 20);
      ctx.restore();
    });

    // Ornate bamboo cylinder
    var cupGrad = ctx.createLinearGradient(-60, 0, 60, 0);
    cupGrad.addColorStop(0, '#5c1111');
    cupGrad.addColorStop(0.32, '#dc2626');
    cupGrad.addColorStop(0.5, '#ef4444');
    cupGrad.addColorStop(0.75, '#b91c1c');
    cupGrad.addColorStop(1, '#5c1111');
    ctx.fillStyle = cupGrad;
    roundRect(ctx, -58, -24, 116, 136, 16);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4; ctx.stroke();
    // Gold bands
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-58, -8, 116, 6);
    ctx.fillRect(-58, 92, 116, 6);
    // Gold emblem plaque
    ctx.fillStyle = '#fef3c7';
    roundRect(ctx, -40, 12, 80, 60, 10); ctx.fill();
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#991b1b';
    ctx.font = '700 19px Sarabun, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('เซียมซี', 0, 34);
    ctx.font = '600 12.5px Sarabun, sans-serif';
    ctx.fillText('ท่าชะอม', 0, 55);
    ctx.restore();

    if (!state.pool.length && !state.allRoster.length) {
      drawPill(ctx, 'ยังไม่มีรายชื่อนักเรียน', w / 2, h * 0.2, 'rgba(15,23,42,0.78)', '#fef3c7', 14);
    } else if ((state.phase === 'reveal' || state.phase === 'done') && state.winners.length) {
      drawPill(ctx, '✨ ' + shortDisplayName(state.winners[0]) + ' ✨', w / 2, Math.max(46, h * 0.16), '#fef08a', '#7f1d1d', 16, '#d97706');
    }
  }

  /* ======================== 5. BALLOON POP ======================== */
  function renderBalloon(ctx, w, h, t, nowSec) {
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.55, '#bae6fd');
    sky.addColorStop(1, '#fce7f3');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Puffy clouds
    ((state.scene && state.scene.clouds) || []).forEach(function (cl) {
      var cx = (cl.x + nowSec * cl.sp) % (w + 160) - 80;
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.save();
      ctx.translate(cx, cl.y);
      ctx.scale(cl.s, cl.s);
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.arc(20, -6, 26, 0, Math.PI * 2); ctx.arc(44, 0, 20, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    // Bunting garland flags
    ctx.strokeStyle = 'rgba(15,23,42,0.22)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(w / 2, 24, w, 2); ctx.stroke();
    for (var bx = 0; bx < w; bx += 42) {
      ctx.fillStyle = PALETTE[(bx / 42) % PALETTE.length];
      ctx.beginPath();
      ctx.moveTo(bx, 0); ctx.lineTo(bx + 42, 0); ctx.lineTo(bx + 21, 28);
      ctx.closePath(); ctx.fill();
    }

    var balloons = (state.scene && state.scene.balloons) || [];
    if (!balloons.length) {
      drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน');
      return;
    }

    balloons.forEach(function (bl) {
      var isWin = bl.isWin;
      var popped = isWin && (state.phase === 'reveal' || state.phase === 'done');
      if (popped) {
        // Shockwave burst ring
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, 44 + Math.sin(nowSec * 6) * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        drawPill(ctx, '💥 ปัง! ' + shortDisplayName(bl.s), bl.x, bl.y, '#fef08a', '#9f1239', 14, '#f43f5e');
        return;
      }

      var scale = 1;
      var wobble = 0;
      if (state.phase === 'running' && isWin) {
        scale = 1 + t * 1.25 + Math.sin(t * 28) * 0.08;
        wobble = Math.sin(nowSec * (14 + t * 32)) * 6 * t;
      } else if (state.phase === 'running') {
        scale = Math.max(0.76, 1 - t * 0.14);
      }

      var x = bl.x + wobble;
      var y = bl.y + Math.sin(nowSec * 2 + bl.phase) * 5.5;
      var rx = 29 * scale;
      var ry = 35 * scale;

      // Curling string
      ctx.strokeStyle = 'rgba(71,85,105,0.65)'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y + ry + 4);
      ctx.quadraticCurveTo(x + 12, y + ry + 26, x - 6, y + ry + 54);
      ctx.stroke();

      // 3D glossy balloon
      ctx.save();
      ctx.translate(x, y);
      var bGrad = ctx.createRadialGradient(-rx * 0.32, -ry * 0.32, 3, 0, 0, ry * 1.15);
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.22, bl.s.color);
      bGrad.addColorStop(1, bl.s.color);
      ctx.fillStyle = bGrad;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      // knot
      ctx.beginPath(); ctx.moveTo(-5, ry - 2); ctx.lineTo(5, ry - 2); ctx.lineTo(0, ry + 6); ctx.closePath(); ctx.fill();
      // glossy reflection arc
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath(); ctx.ellipse(-rx * 0.38, -ry * 0.34, rx * 0.2, ry * 0.32, -0.45, 0, Math.PI * 2); ctx.fill();

      // Cute expressive face
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-rx * 0.24, -ry * 0.05, 2.8 * scale, 0, Math.PI * 2); ctx.arc(rx * 0.24, -ry * 0.05, 2.8 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (isWin && state.phase === 'running' && t > 0.35) {
        ctx.arc(0, ry * 0.24, 5.5 * scale, 0, Math.PI * 2);
      } else {
        ctx.arc(0, ry * 0.14, 6.5 * scale, 0.2, Math.PI - 0.2);
      }
      ctx.stroke();
      // Sweat drop when nervous!
      if (isWin && state.phase === 'running' && t > 0.45) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(rx * 0.48, -ry * 0.18, 4.5 * scale, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      drawPill(ctx, shortDisplayName(bl.s), x, y + ry + 18, 'rgba(255,255,255,0.94)', '#0f172a', 11.5, bl.s.color);
    });
  }

  /* ======================== 6. WIZARD CAULDRON ======================== */
  function renderCauldron(ctx, w, h, t, nowSec) {
    var bg = ctx.createRadialGradient(w / 2, h * 0.56, 20, w / 2, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#5b21b6');
    bg.addColorStop(0.5, '#1e1b4b');
    bg.addColorStop(1, '#090b1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Floating enchanted sparkles/runes
    ((state.scene && state.scene.runes) || []).forEach(function (rn) {
      var ry = (rn.y - nowSec * rn.sp) % (h * 0.8);
      if (ry < 0) ry += h * 0.8;
      var al = 0.25 + Math.sin(nowSec * 3.5 + rn.p) * 0.25;
      ctx.fillStyle = 'rgba(216,180,254,' + al.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(rn.x, ry, 2.2, 0, Math.PI * 2); ctx.fill();
    });

    var bottles = (state.scene && state.scene.bottles) || [];
    var cx = w / 2;
    var cy = h * 0.63;

    // Orbiting corked glass potion flasks
    if (state.phase !== 'reveal' && state.phase !== 'done') {
      bottles.forEach(function (bt) {
        var spin = nowSec * (state.phase === 'running' ? 3.8 : 0.65);
        var shrink = state.phase === 'running' ? Math.max(0.18, 1 - t * 0.88) : 1;
        var x = cx + Math.cos(bt.angle + spin) * bt.radX * shrink;
        var y = cy - 48 + Math.sin(bt.angle + spin) * bt.radY * shrink;
        // Flask shape
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(shrink, shrink);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-4, -22, 8, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = bt.s.color;
        ctx.beginPath(); ctx.arc(0, 2, 11, 0, Math.PI); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        drawPill(ctx, shortDisplayName(bt.s), x, y + 22 * shrink, bt.s.color, '#ffffff', Math.max(9.5, 11.5 * shrink));
      });
    }

    // Cast iron cauldron body with metallic gradient & handles
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx - 90, cy + 8, 18, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 90, cy + 8, 18, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();

    var potGrad = ctx.createRadialGradient(cx - 34, cy + 2, 10, cx, cy + 26, 98);
    potGrad.addColorStop(0, '#4b5563');
    potGrad.addColorStop(0.55, '#1f2937');
    potGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = potGrad;
    ctx.beginPath(); ctx.ellipse(cx, cy + 26, 92, 56, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 3; ctx.stroke();

    // Glowing fire & logs in front of base
    for (var fi = -56; fi <= 56; fi += 22) {
      var fh = 26 + Math.sin(nowSec * 16 + fi) * 8;
      ctx.fillStyle = Math.abs(fi) % 44 === 0 ? '#f97316' : '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx + fi - 13, cy + 94);
      ctx.quadraticCurveTo(cx + fi, cy + 94 - fh * 1.38, cx + fi + 13, cy + 94);
      ctx.fill();
    }
    ctx.fillStyle = '#78350f';
    roundRect(ctx, cx - 68, cy + 90, 136, 11, 5); ctx.fill();

    // Rainbow glowing brew inside rim
    var brewHue = state.phase === 'running' ? (nowSec * 170) % 360 : (state.phase === 'reveal' || state.phase === 'done') ? 148 : 275;
    ctx.save();
    ctx.shadowColor = 'hsl(' + brewHue + ',90%,60%)'; ctx.shadowBlur = 24;
    ctx.fillStyle = 'hsla(' + brewHue + ',85%,62%,0.96)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 16, 78, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Rising potion bubbles
    ((state.scene && state.scene.bubbles) || []).forEach(function (bb) {
      var lift = ((nowSec * bb.sp + bb.y) % 1) * (state.phase === 'running' ? 185 : 105);
      var bx = cx + (bb.x - 0.5) * 135;
      var by = cy - 18 - lift;
      ctx.fillStyle = 'hsla(' + ((brewHue + 45) % 360) + ',95%,78%,' + (1 - lift / 195).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(bx, by, bb.r * (state.phase === 'running' ? 1.35 : 0.85), 0, Math.PI * 2); ctx.fill();
    });

    // Rim highlight
    ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(cx, cy - 16, 82, 23, 0, 0, Math.PI * 2); ctx.stroke();

    // Giant winner crystal bubble when done!
    if ((state.phase === 'reveal' || state.phase === 'done') && state.winners.length) {
      var byWin = cy - 118 + Math.sin(nowSec * 3) * 6;
      ctx.save();
      ctx.shadowColor = '#34d399'; ctx.shadowBlur = 28;
      ctx.fillStyle = 'rgba(167,243,208,0.28)';
      ctx.beginPath(); ctx.arc(cx, byWin, 52, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a7f3d0'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      drawPill(ctx, shortDisplayName(state.winners[0]), cx, byWin, '#fef08a', '#312e81', 15, '#34d399');
    }

    if (!bottles.length) {
      drawPill(ctx, 'ยังไม่มีรายชื่อนักเรียน', w / 2, h * 0.22, 'rgba(15,23,42,0.78)', '#fde68a', 14);
    }
  }

  /* ======================== 7. BREAKING NEWS ======================== */
  function renderBreakingNews(ctx, w, h, t, nowSec) {
    var cast = (state.scene && state.scene.cast) || [];
    var winS = (state.scene && state.scene.winner) || cast[0];
    // Studio navy backdrop with angled graphic stripes
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0b1f3a'); bg.addColorStop(0.6, '#132d54'); bg.addColorStop(1, '#091527');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(239,68,68,0.12)';
    for (var si = -h; si < w; si += 72) {
      ctx.beginPath(); ctx.moveTo(si, h); ctx.lineTo(si + 32, h); ctx.lineTo(si + 140, 0); ctx.lineTo(si + 108, 0); ctx.closePath(); ctx.fill();
    }
    // Live red badge
    var blink = Math.floor(nowSec * 3) % 2 === 0;
    drawPill(ctx, (blink ? '● ' : '○ ') + 'LIVE  ข่าวด่วนห้องเรียน', w - 112, 26, '#dc2626', '#ffffff', 12, '#fca5a5');

    if (!cast.length) { drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน'); return; }

    var showS = winS;
    if (state.phase === 'running' && t < 0.78) {
      var idx = Math.floor(nowSec * (11 - t * 6)) % cast.length;
      showS = cast[idx];
    } else if (state.phase === 'idle') {
      showS = cast[Math.floor(nowSec * 0.7) % cast.length];
    }

    // Center suspect frame
    var fx = w / 2 - 150, fy = h * 0.2, fw = 300, fh = h * 0.56;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, fx, fy, fw, fh, 16); ctx.fill();
    ctx.strokeStyle = (state.phase === 'reveal' || state.phase === 'done') ? '#facc15' : '#60a5fa';
    ctx.lineWidth = 3; ctx.stroke();

    // Silhouette avatar + badge
    ctx.fillStyle = showS.color || '#3b82f6';
    ctx.beginPath(); ctx.arc(w / 2, fy + fh * 0.36, 36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(w / 2, fy + fh * 0.33, 20, 0, Math.PI * 2); ctx.fill();
    drawPill(ctx, shortDisplayName(showS), w / 2, fy + fh * 0.74, '#f8fafc', '#0f172a', 17, '#dc2626');

    if (state.phase === 'reveal' || state.phase === 'done' || (state.phase === 'running' && t >= 0.78)) {
      ctx.save();
      ctx.translate(w / 2 + 86, fy + 26); ctx.rotate(0.18);
      drawPill(ctx, 'จับตา!', 0, 0, '#dc2626', '#fef08a', 18, '#fef08a');
      ctx.restore();
      drawPill(ctx, state.lastCharge || NEWS_CHARGES[0], w / 2, fy + fh - 16, 'rgba(15,23,42,0.85)', '#fde68a', 11.5);
    }

    // Bottom crimson scrolling ticker
    ctx.fillStyle = '#b91c1c'; ctx.fillRect(0, h - 40, w, 40);
    ctx.fillStyle = '#fef08a'; ctx.fillRect(0, h - 40, 108, 40);
    ctx.fillStyle = '#7f1d1d'; ctx.font = '700 14px Sarabun, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ด่วนที่สุด!', 54, h - 20);
    ctx.save();
    ctx.beginPath(); ctx.rect(112, h - 40, w - 112, 40); ctx.clip();
    var msg = 'พบผู้ต้องสงสัยความรู้เต็มหัวกำลังซ่อนตัวในห้องเรียน · ทีมข่าวกำลังซูมหาตัวผู้โชคดี · ห้ามกระพริบตา!   ';
    ctx.fillStyle = '#ffffff'; ctx.font = '600 15px Sarabun, sans-serif'; ctx.textAlign = 'left';
    var tx = w - ((nowSec * 90) % (w + 680));
    ctx.fillText(msg + msg, tx, h - 20);
    ctx.restore();
  }

  /* ======================== 8. DOG STEALS NAME ======================== */
  function renderDogSteal(ctx, w, h, t, nowSec) {
    var cast = (state.scene && state.scene.cast) || [];
    var decoy = (state.scene && state.scene.decoy) || cast[0];
    var winS = (state.scene && state.scene.winner) || cast[0];
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fef3c7'); bg.addColorStop(1, '#fde68a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    if (!cast.length) { drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน'); return; }

    var cx = w / 2, cy = h * 0.48, r = Math.min(w, h) * 0.34;
    // Ultra-plain classic wheel (the setup!)
    var angle = state.phase === 'running' ? Math.pow(Math.min(1, t / 0.56), 0.45) * 14 : (state.phase === 'idle' ? nowSec * 0.4 : 14);
    var slices = Math.min(cast.length, 8);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
    for (var i = 0; i < slices; i++) {
      var a0 = (i / slices) * Math.PI * 2, a1 = ((i + 1) / slices) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath();
      ctx.fillStyle = cast[i].color; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save(); ctx.rotate((a0 + a1) / 2);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 12px Sarabun, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(shortDisplayName(cast[i]).slice(0, 9), r - 12, 4);
      ctx.restore();
    }
    ctx.restore();
    // Pointer
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(cx, cy - r + 8); ctx.lineTo(cx - 12, cy - r - 14); ctx.lineTo(cx + 12, cy - r - 14); ctx.closePath(); ctx.fill();

    // At t > 0.56: Goofy puppy sprints across and steals decoy card!
    if (state.phase === 'running' && t >= 0.56) {
      var dt = (t - 0.56) / 0.44;
      var dogX = -80 + dt * (w + 180);
      var dogY = cy + 28 + Math.abs(Math.sin(nowSec * 18)) * -18;
      // Muddy pawprints trail
      ctx.fillStyle = 'rgba(120,53,15,0.45)';
      for (var px = 40; px < Math.min(dogX - 30, w); px += 52) {
        ctx.beginPath(); ctx.arc(px, cy + 56, 7, 0, Math.PI * 2); ctx.fill();
      }
      // Decoy card in mouth!
      drawPill(ctx, shortDisplayName(decoy), dogX + 46, dogY - 12, '#ffffff', '#b91c1c', 12, '#ef4444');
      // Cartoon golden puppy
      ctx.save(); ctx.translate(dogX, dogY);
      ctx.fillStyle = '#d97706';
      roundRect(ctx, -32, -16, 56, 28, 12); ctx.fill(); // body
      ctx.beginPath(); ctx.arc(24, -18, 17, 0, Math.PI * 2); ctx.fill(); // head
      ctx.fillStyle = '#92400e';
      ctx.beginPath(); ctx.ellipse(14, -22, 6, 12, 0.3, 0, Math.PI * 2); ctx.fill(); // floppy ear
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(30, -21, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(39, -15, 3.2, 0, Math.PI * 2); ctx.fill(); // nose
      ctx.restore();
      drawPill(ctx, '🐕 เฮ้ย! น้องหมาคาบป้ายหนีไป!', w / 2, 34, '#7c2d12', '#fef08a', 14, '#fbbf24');
    }
    if (state.phase === 'reveal' || state.phase === 'done') {
      drawPill(ctx, '🐾 ป้ายที่เหลือตกอยู่: ' + shortDisplayName(winS), w / 2, cy, '#fef08a', '#7c2d12', 18, '#d97706');
    }
  }

  /* ======================== 9. FAKE BSOD CRASH ======================== */
  function renderBsodCrash(ctx, w, h, t, nowSec) {
    var cast = (state.scene && state.scene.cast) || [];
    var winS = (state.scene && state.scene.winner) || cast[0];
    if (!cast.length) { ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h); drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน'); return; }

    var isGlitch = state.phase === 'running' && t >= 0.42 && t < 0.56;
    var isBlue = (state.phase === 'running' && t >= 0.56 && t < 0.9) || false;

    if (isBlue) {
      ctx.fillStyle = '#0078d7'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.font = '700 ' + Math.round(Math.min(72, h * 0.19)) + 'px Sarabun, sans-serif';
      ctx.fillText(':(', 48, 42);
      ctx.font = '700 21px Sarabun, sans-serif';
      ctx.fillText('ระบบเกิดอาการลังเลอย่างรุนแรง — ERROR 404: เลือกไม่ถูก!', 48, h * 0.36);
      ctx.font = '500 15px Sarabun, sans-serif';
      var pct = Math.min(100, Math.round(((t - 0.56) / 0.34) * 100));
      ctx.fillText('กำลังรีบูตสมองครูใหม่… ' + pct + '% เสร็จสมบูรณ์', 48, h * 0.50);
      ctx.fillText('STOP_CODE: TOO_MANY_SMART_STUDENTS_IN_ROOM', 48, h * 0.62);
      return;
    }

    // Normal boring white slot list
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
    var baseIdx = state.phase === 'running' ? Math.floor(nowSec * 14) : 0;
    for (var row = -2; row <= 2; row++) {
      var s = (state.phase === 'reveal' || state.phase === 'done' || (state.phase === 'running' && t >= 0.9)) && row === 0
        ? winS
        : cast[(baseIdx + row + cast.length * 4) % cast.length];
      var ry = h / 2 + row * 48;
      var active = row === 0;
      ctx.fillStyle = active ? (state.phase === 'reveal' || state.phase === 'done' ? '#dcfce7' : '#e0f2fe') : 'transparent';
      roundRect(ctx, w * 0.2, ry - 20, w * 0.6, 40, 10); ctx.fill();
      ctx.fillStyle = active ? '#0f172a' : 'rgba(15,23,42,0.35)';
      ctx.font = (active ? '700 20px' : '500 16px') + ' Sarabun, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(shortDisplayName(s), w / 2, ry);
    }
    if (isGlitch) {
      for (var gi = 0; gi < 14; gi++) {
        ctx.fillStyle = gi % 2 === 0 ? 'rgba(239,68,68,0.45)' : 'rgba(6,182,212,0.45)';
        ctx.fillRect(Math.random() * w * 0.2, Math.random() * h, w * (0.4 + Math.random() * 0.6), 8 + Math.random() * 20);
      }
      drawPill(ctx, '⚠️ ระบบกำลังแฮงก์!', w / 2, h * 0.2, '#dc2626', '#ffffff', 16);
    }
  }

  /* ======================== 10. BLACKOUT NIGHT CAM ======================== */
  function renderBlackoutCam(ctx, w, h, t, nowSec) {
    var eyes = (state.scene && state.scene.eyes) || [];
    var winEye = eyes.find(function (e) { return e.isWin; }) || eyes[0];
    var lightsOn = state.phase === 'reveal' || state.phase === 'done' || state.phase === 'idle';

    ctx.fillStyle = lightsOn ? '#fefce8' : '#050810';
    ctx.fillRect(0, 0, w, h);

    if (!eyes.length) { drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน'); return; }

    var beamX = w / 2 + Math.sin(nowSec * 3.1) * (w * 0.36);
    var beamY = h * 0.5 + Math.cos(nowSec * 2.2) * (h * 0.18);
    if (state.phase === 'running' && t > 0.78 && winEye) {
      beamX = winEye.x; beamY = winEye.y;
    }

    if (!lightsOn) {
      var fg = ctx.createRadialGradient(beamX, beamY, 10, beamX, beamY, 118);
      fg.addColorStop(0, 'rgba(52,211,153,0.42)');
      fg.addColorStop(0.6, 'rgba(16,185,129,0.14)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
    }

    eyes.forEach(function (e) {
      var jx = state.phase === 'running' ? Math.sin(nowSec * 3 + e.ph) * 14 : 0;
      var jy = state.phase === 'running' ? Math.cos(nowSec * 2.4 + e.ph) * 8 : 0;
      var ex = e.x + jx, ey = e.y + jy;
      var lit = lightsOn || Math.hypot(ex - beamX, ey - beamY) < 92;
      // Cartoon blinking eyes in the dark
      var blink = Math.sin(nowSec * 2 + e.ph * 3) > 0.92;
      if (!blink) {
        ctx.fillStyle = '#fef9c3';
        ctx.strokeStyle = lightsOn ? '#334155' : 'rgba(255,255,255,0.25)';
        ctx.lineWidth = lightsOn ? 1.8 : 1;
        ctx.beginPath(); ctx.ellipse(ex - 11, ey - 8, 8, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(ex + 11, ey - 8, 8, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(ex - 10, ey - 7, 4, 0, Math.PI * 2); ctx.arc(ex + 12, ey - 7, 4, 0, Math.PI * 2); ctx.fill();
      }
      if (lit) {
        var winLit = e.isWin && (state.phase === 'reveal' || state.phase === 'done');
        drawPill(ctx, shortDisplayName(e.s), ex, ey + 20, winLit ? '#fde047' : 'rgba(15,23,42,0.82)', winLit ? '#064e3b' : '#a7f3d0', winLit ? 14 : 11, winLit ? '#10b981' : null);
      }
    });
    if (!lightsOn) drawPill(ctx, '🔦 โหมดไฟดับ — กำลังส่องหาตัว!', w / 2, 34, 'rgba(6,78,59,0.88)', '#6ee7b7', 12.5);
  }

  /* ======================== 11. METEOR BOUNCE ======================== */
  function renderMeteorBounce(ctx, w, h, t, nowSec) {
    var cast = (state.scene && state.scene.cast) || [];
    var kids = cast.slice(0, 8);
    var decoyIdx = Math.min(kids.length - 1, 1);
    var winIdx = Math.max(0, kids.findIndex(function (s) { return state.scene.winner && s.key === state.scene.winner.key; }));

    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0ea5e9'); sky.addColorStop(0.7, '#bae6fd'); sky.addColorStop(1, '#fef3c7');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15803d'; ctx.fillRect(0, h * 0.78, w, h * 0.22);

    if (!kids.length) { drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน'); return; }

    var pos = kids.map(function (_, i) { return w * (0.1 + (0.8 * i) / Math.max(1, kids.length - 1)); });
    kids.forEach(function (s, i) {
      var hop = state.phase === 'running' ? Math.abs(Math.sin(nowSec * 9 + i)) * -18 : 0;
      var kx = pos[i], ky = h * 0.76 + hop;
      ctx.fillStyle = s.color;
      roundRect(ctx, kx - 12, ky - 22, 24, 24, 6); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(kx, ky - 32, 11, 0, Math.PI * 2); ctx.fill();
      var hit = i === winIdx && (state.phase === 'reveal' || state.phase === 'done');
      drawPill(ctx, shortDisplayName(s), kx, ky + 18, hit ? '#fef08a' : 'rgba(15,23,42,0.78)', hit ? '#991b1b' : '#ffffff', 11);
    });

    // Meteor streaking down -> BOINGS off decoy -> slams winner!
    var mx = w * 0.5, my = -40;
    if (state.phase === 'running') {
      if (t < 0.65) {
        var mt = t / 0.65;
        mx = w * 0.1 + (pos[decoyIdx] - w * 0.1) * mt;
        my = -30 + (h * 0.68 + 30) * mt;
      } else {
        var bt = (t - 0.65) / 0.35;
        mx = pos[decoyIdx] + (pos[winIdx] - pos[decoyIdx]) * bt;
        my = h * 0.68 - Math.sin(bt * Math.PI) * 180;
        drawPill(ctx, 'BOING! เด้ง!', pos[decoyIdx], h * 0.52, '#fef08a', '#b91c1c', 14);
      }
    } else if (state.phase === 'reveal' || state.phase === 'done') {
      mx = pos[winIdx]; my = h * 0.64;
      // Cartoon smoke puff
      ctx.fillStyle = 'rgba(100,116,139,0.45)';
      ctx.beginPath(); ctx.arc(mx - 22, h * 0.72, 26, 0, Math.PI * 2); ctx.arc(mx + 22, h * 0.72, 26, 0, Math.PI * 2); ctx.fill();
    }
    if (my > -35) {
      ctx.save();
      ctx.shadowColor = '#f97316'; ctx.shadowBlur = 24;
      ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(mx - 5, my - 5, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  /* ======================== 12. GHOST BEDSHEETS ======================== */
  function renderGhostSheets(ctx, w, h, t, nowSec) {
    var cast = (state.scene && state.scene.cast) || [];
    var ghosts = cast.slice(0, 8);
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e1b4b'); bg.addColorStop(1, '#312e81');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    if (!ghosts.length) { drawEmptyStageText(ctx, w, h, 'ยังไม่มีรายชื่อนักเรียน'); return; }

    var winIdx = Math.max(0, ghosts.findIndex(function (s) { return state.scene.winner && s.key === state.scene.winner.key; }));
    ghosts.forEach(function (s, i) {
      var angle = (i / ghosts.length) * Math.PI * 2 + (state.phase === 'running' ? nowSec * 3.2 : nowSec * 0.5);
      var radX = w * 0.34, radY = h * 0.24;
      var gx = w / 2 + Math.cos(angle) * radX;
      var gy = h * 0.52 + Math.sin(angle) * radY;
      var isWin = i === winIdx;
      var blownAway = !isWin && state.phase === 'running' && t > 0.52 + (i / ghosts.length) * 0.34;
      if (blownAway) gy -= 220;
      if (isWin && (state.phase === 'reveal' || state.phase === 'done')) {
        gx = w / 2; gy = h * 0.48;
        drawPill(ctx, '👻 ถอดผ้าแล้วคือ: ' + shortDisplayName(s), gx, gy, '#fef08a', '#312e81', 18, '#a78bfa');
        return;
      }
      ctx.save();
      ctx.translate(gx, gy);
      if (isWin && state.phase === 'running' && t > 0.78) ctx.translate(Math.sin(nowSec * 40) * 6, 0);
      ctx.fillStyle = blownAway ? 'rgba(255,255,255,0.28)' : '#f8fafc';
      ctx.beginPath(); ctx.arc(0, -10, 22, Math.PI, 0); ctx.lineTo(22, 18); ctx.lineTo(10, 10); ctx.lineTo(0, 18); ctx.lineTo(-10, 10); ctx.lineTo(-22, 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath(); ctx.arc(-7, -10, 3.2, 0, Math.PI * 2); ctx.arc(7, -10, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
  }

  function drawEmptyStageText(ctx, w, h, msg) {
    drawPill(ctx, msg, w / 2, h / 2, 'rgba(15,23,42,0.78)', '#f8fafc', 15);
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

  /* ======================== 3D Engine Lazy Loader & Cutscene ======================== */
  var MODES_3D = {
    duck: true, ufo: true, claw: true, siamsi: true, balloon: true, cauldron: true,
    breaking: true, dog: true, bsod: true, blackout: true, meteor: true, ghost: true
  };

  function modeHas3D(mode) {
    return !!MODES_3D[mode];
  }

  function ensure3DEngine() {
    if (!state.enable3D || !modeHas3D(state.mode)) return;
    if (state.engine3DState === 'ready' || state.engine3DState === 'loading' || state.engine3DState === 'failed') return;
    state.engine3DState = 'loading';
    import('./academic-randomizer-3d.js?v=20261224-3d3').then(function () {
      var eng = global.AcademicRandomizer3D;
      if (eng && eng.isSupported()) {
        state.engine3DState = 'ready';
        state.scene3DDirty = true;
      } else {
        state.engine3DState = 'failed';
      }
      sync3DToggleUI();
    }).catch(function () {
      state.engine3DState = 'failed';
      sync3DToggleUI();
    });
  }

  function buildCastFor3D() {
    var list = sampleDisplayRoster(state.mode === 'duck' ? 8 : (state.mode === 'ufo' ? 10 : 12));
    var winnerMap = {};
    state.winners.forEach(function (ww) { winnerMap[ww.key] = true; });
    return list.map(function (s, idx) {
      return {
        label: shortDisplayName(s),
        isWin: state.winners.length ? !!winnerMap[s.key] : (idx === 0)
      };
    });
  }

  function sync3DToggleUI() {
    var btn = document.getElementById('rnd-btn-3d');
    var c3d = document.getElementById('rnd-canvas-3d');
    var shell = document.getElementById('rnd-stage-shell');
    var supportedHere = modeHas3D(state.mode) && state.engine3DState !== 'failed';
    if (btn) {
      btn.disabled = !supportedHere;
      btn.setAttribute('aria-pressed', (state.enable3D && supportedHere) ? 'true' : 'false');
      btn.textContent = !modeHas3D(state.mode) ? '2D' : (state.enable3D && state.engine3DState !== 'failed' ? '🧊 3D' : '2D');
      btn.title = modeHas3D(state.mode)
        ? (state.engine3DState === 'failed' ? 'อุปกรณ์นี้ไม่รองรับ WebGL 3D (ใช้ 2D แทน)' : 'เปิด/ปิดเวที 3 มิติ')
        : 'โหมดนี้แสดงแบบ 2D + คัทซีน (3D กำลังทยอยเพิ่มในเฟส 2)';
    }
    var active3D = state.enable3D && modeHas3D(state.mode) && state.engine3DState === 'ready';
    if (c3d) c3d.hidden = !active3D;
    if (shell) shell.classList.toggle('is-3d-active', active3D);
  }

  function clearCutscene() {
    if (state.cutscenePeakTimer) {
      clearTimeout(state.cutscenePeakTimer);
      state.cutscenePeakTimer = 0;
    }
    var cs = document.getElementById('rnd-cutscene');
    var shell = document.getElementById('rnd-stage-shell');
    if (cs) {
      cs.classList.remove('is-active', 'is-peak');
      cs.hidden = true;
    }
    if (shell) {
      shell.classList.remove('is-cutscene-anticipation', 'is-cutscene-peak');
    }
  }

  function playCutsceneRiser() {
    if (!state.soundOn) return;
    [220, 261.63, 311.13, 369.99].forEach(function (f, i) {
      setTimeout(function () { playTone(f, 0.14, 'triangle', 0.055, f * 1.08); }, i * 110);
    });
  }

  function playCutsceneImpact() {
    if (!state.soundOn) return;
    playNoiseBurst(0.18, 0.09);
    playTone(130, 0.36, 'sawtooth', 0.085, 58);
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
      if (t >= 1) enterRevealPhase(w, h);
    }

    ensure3DEngine();
    var use3D = false;
    var c3d = document.getElementById('rnd-canvas-3d');
    if (c3d && state.enable3D && modeHas3D(state.mode) && state.engine3DState === 'ready' && global.AcademicRandomizer3D) {
      if (c3d.hidden) sync3DToggleUI();
      use3D = global.AcademicRandomizer3D.renderFrame(c3d, state.mode, {
        t: t,
        phase: state.phase,
        cast: buildCastFor3D(),
        sceneDirty: state.scene3DDirty,
        seedOffset: state.seed3D
      });
      state.scene3DDirty = false;
    }

    if (use3D) {
      ctx.clearRect(0, 0, w, h);
    } else {
      if (c3d && !c3d.hidden) sync3DToggleUI();
      if (state.mode === 'duck') renderDuck(ctx, w, h, t, nowSec);
      else if (state.mode === 'ufo') renderUfo(ctx, w, h, t, nowSec);
      else if (state.mode === 'claw') renderClaw(ctx, w, h, t, nowSec);
      else if (state.mode === 'siamsi') renderSiamsi(ctx, w, h, t, nowSec);
      else if (state.mode === 'balloon') renderBalloon(ctx, w, h, t, nowSec);
      else if (state.mode === 'cauldron') renderCauldron(ctx, w, h, t, nowSec);
      else if (state.mode === 'breaking') renderBreakingNews(ctx, w, h, t, nowSec);
      else if (state.mode === 'dog') renderDogSteal(ctx, w, h, t, nowSec);
      else if (state.mode === 'bsod') renderBsodCrash(ctx, w, h, t, nowSec);
      else if (state.mode === 'blackout') renderBlackoutCam(ctx, w, h, t, nowSec);
      else if (state.mode === 'meteor') renderMeteorBounce(ctx, w, h, t, nowSec);
      else renderGhostSheets(ctx, w, h, t, nowSec);
    }

    drawProgressStrip(ctx, w, h, t);
    if (!use3D && (state.phase === 'running' || state.phase === 'idle')) drawTwistBanner(ctx, w);
    drawConfetti(ctx, h);
  }

  function startLoop() {
    if (state.rafId) return;
    function tick() {
      var panel = document.getElementById('tab-randomizer');
      if (panel && !panel.hidden) drawFrame();
      state.rafId = global.requestAnimationFrame(tick);
    }
    state.rafId = global.requestAnimationFrame(tick);
  }

  /* ======================== Game Actions ======================== */
  function cancelRevealTimer() {
    if (state.revealTimer) {
      clearTimeout(state.revealTimer);
      state.revealTimer = 0;
    }
    clearCutscene();
  }

  function startSpin() {
    if (state.phase === 'running' || state.phase === 'reveal') return;
    rebuildRoster();
    if (!state.pool.length) {
      if (state.noRepeat && state.allRoster.length > 0 && Object.keys(state.pickedKeys).length > 0) {
        setStatus('สุ่มครบทุกคนแล้วครับ! กด "รีเซ็ตที่สุ่มแล้ว" เพื่อเริ่มรอบใหม่');
      } else {
        setStatus('ยังไม่มีรายชื่อสำหรับสุ่มครับ — ลองเลือกห้องเรียนหรือพิมพ์รายชื่อเองด้านล่าง');
      }
      return;
    }

    cancelRevealTimer();
    clearCutscene();
    state.groups = null;
    var n = Math.max(1, Math.min(state.pool.length, Number(state.pickCount) || 1));
    state.decoyWinners = shuffle(state.pool).slice(0, n);
    state.winners = state.decoyWinners.slice();
    state.resolvedTwist = state.twistMode === 'mystery'
      ? TWIST_POOL[Math.floor(Math.random() * TWIST_POOL.length)]
      : state.twistMode;
    state.twistNote = '';
    state.lastChallenge = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
    state.lastCharge = NEWS_CHARGES[Math.floor(Math.random() * NEWS_CHARGES.length)];
    state.lastFortune = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
    state.phase = 'running';
    state.animStart = performance.now();
    state.animDuration = clampSpeedMs(state.speedMs);
    state.confetti = [];

    syncCanvasSize();
    state.seed3D += 1;
    state.scene3DDirty = true;
    state.scene = buildScene(state.mode, Math.max(320, state.cw), Math.max(240, state.ch));
    sync3DToggleUI();

    hideWinnerOverlay();
    setStatus('กำลังลุ้น…');
    playStartSfx(state.mode);
    updateControlsDisabled();
  }

  function enterRevealPhase(w, h) {
    state.phase = 'reveal';
    updateControlsDisabled();
    setStatus('🎬 กำลังเฉลยผู้โชคดี…');

    var cs = document.getElementById('rnd-cutscene');
    var cap = document.getElementById('rnd-cs-caption');
    var shell = document.getElementById('rnd-stage-shell');
    var modeObj = MODES.find(function (m) { return m.id === state.mode; }) || MODES[0];
    var isTwist = state.resolvedTwist && state.resolvedTwist !== 'normal';

    if (cap) {
      cap.textContent = isTwist
        ? '⚡ มีอะไรแปลกๆ เกิดขึ้น… เตรียมดูผลหักมุม!'
        : (modeObj.icon + ' ได้ผู้โชคดีแล้ว!');
    }
    if (cs) {
      cs.hidden = false;
      cs.classList.remove('is-peak');
      void cs.offsetWidth;
      cs.classList.add('is-active');
    }
    if (shell) {
      shell.classList.remove('is-cutscene-peak');
      shell.classList.add('is-cutscene-anticipation');
    }

    // Beat 1: Anticipation (0–520ms)
    playCutsceneRiser();

    // Beat 2: Impact Peak (520ms)
    state.cutscenePeakTimer = setTimeout(function () {
      state.cutscenePeakTimer = 0;
      if (cs) cs.classList.add('is-peak');
      if (shell) {
        shell.classList.remove('is-cutscene-anticipation');
        shell.classList.add('is-cutscene-peak');
      }
      playCutsceneImpact();
      spawnConfetti(w, h, 140);
      playWinSfx(state.mode);
      setStatus('🎉 ได้ผู้โชคดีแล้ว!');
    }, 520);

    // Beat 3: Holographic 3D Card Reveal (1380ms)
    state.revealTimer = setTimeout(function () {
      state.revealTimer = 0;
      clearCutscene();
      finishSpin();
    }, 1380);
  }

  function findNeighbor(student, dir) {
    var roster = state.allRoster.filter(function (s) { return !state.excludedKeys[s.key]; });
    if (!roster.length) return student;
    var idx = roster.findIndex(function (s) { return s.key === student.key; });
    if (idx === -1) return student;
    var step = dir < 0 ? -1 : 1;
    // Walk to nearest unpicked neighbor if noRepeat is ON; otherwise immediate neighbor
    for (var i = 1; i <= roster.length; i++) {
      var cand = roster[(idx + step * i + roster.length * 4) % roster.length];
      if (!state.noRepeat || !state.pickedKeys[cand.key]) {
        return cand;
      }
    }
    return roster[(idx + step + roster.length) % roster.length];
  }

  function applyTwistOutcome() {
    var tw = state.resolvedTwist || 'normal';
    var decoy = state.decoyWinners.slice();
    state.twistNote = '';
    if (!decoy.length || tw === 'normal') {
      state.winners = decoy;
      return;
    }
    if (tw === 'last') {
      state.winners = decoy;
      state.twistNote = state.mode === 'duck'
        ? '⚡ หักมุม! รอบนี้เอา "เป็ดตัวที่ช้าที่สุด" เข้าเส้นชัย!'
        : '⚡ หักมุม! รอบนี้เอา "อันดับสุดท้าย / คนรั้งท้าย" เป็นผู้ถูกเลือก!';
      return;
    }
    if (tw === 'left' || tw === 'right') {
      var dir = tw === 'left' ? -1 : 1;
      state.winners = decoy.map(function (s) { return findNeighbor(s, dir); });
      state.twistNote = tw === 'left'
        ? '⚡ หักมุม! เปลี่ยนเป็น "คนนั่งทางซ้าย / เลขที่ก่อนหน้า"'
        : '⚡ หักมุม! เปลี่ยนเป็น "คนนั่งทางขวา / เลขที่ถัดไป"';
      return;
    }
    if (tw === 'delegate') {
      state.winners = decoy;
      state.twistNote = '🔄 รอดตัว! ชี้เลือกเพื่อน 1 คนในห้องมาตอบแทน (หรือกดสุ่มต่อ)';
      return;
    }
    if (tw === 'shield') {
      state.winners = decoy;
      state.twistNote = '🛡️ ได้โล่กันโดน — รอดตัวรอบนี้! กดสุ่มหาคนต่อไปได้เลย';
      return;
    }
    if (tw === 'pair') {
      var used = {};
      decoy.forEach(function (s) { used[s.key] = true; });
      var mates = shuffle(state.pool.filter(function (s) { return !used[s.key]; }));
      if (!mates.length) {
        mates = shuffle(state.allRoster.filter(function (s) { return !state.excludedKeys[s.key] && !used[s.key]; }));
      }
      state.winners = mates.length ? decoy.concat([mates[0]]) : decoy;
      state.twistNote = '👯 หักมุมแพ็กคู่! ผู้โชคดี + เพื่อนคู่หูช่วยกันตอบ';
      return;
    }
    if (tw === 'challenge') {
      state.winners = decoy;
      state.twistNote = '🎤 ภารกิจพิเศษ: ' + state.lastChallenge;
    }
  }

  function finishSpin() {
    state.phase = 'done';
    applyTwistOutcome();
    state.winners.forEach(function (win) {
      if (state.noRepeat) state.pickedKeys[win.key] = true;
    });
    if (state.resolvedTwist && state.resolvedTwist !== 'normal') {
      playTwistSfx();
    }
    rebuildRoster();
    showWinnerOverlay();
    renderRosterDrawer();
    setStatus((state.resolvedTwist !== 'normal' ? '[หักมุม] ' : '') + 'สุ่มได้ ' + state.winners.map(shortDisplayName).join(', '));
    updateControlsDisabled();
  }

  function showWinnerOverlay() {
    var box = document.getElementById('rnd-winner-overlay');
    if (!box) return;
    var modeObj = MODES.find(function (m) { return m.id === state.mode; }) || MODES[0];
    var titleEl = document.getElementById('rnd-win-mode-lbl');
    var twistEl = document.getElementById('rnd-win-twist');
    var stampEl = document.getElementById('rnd-twist-stamp');
    var decoyEl = document.getElementById('rnd-win-decoy');
    var namesEl = document.getElementById('rnd-win-names');
    var fortuneEl = document.getElementById('rnd-win-fortune');
    if (stampEl) {
      stampEl.hidden = !(state.resolvedTwist && state.resolvedTwist !== 'normal');
    }
    if (titleEl) {
      titleEl.textContent = state.resolvedTwist !== 'normal'
        ? (modeObj.icon + ' เฉลยกติกา: ' + (TWIST_LABELS[state.resolvedTwist] || ''))
        : (modeObj.icon + ' ผู้โชคดีรอบนี้');
    }
    if (twistEl) {
      twistEl.hidden = !state.twistNote;
      twistEl.textContent = state.twistNote;
    }
    if (decoyEl) {
      var changed = (state.resolvedTwist === 'left' || state.resolvedTwist === 'right') && state.decoyWinners.length;
      decoyEl.hidden = !changed;
      if (changed) decoyEl.textContent = 'สุ่มได้เดิม: ' + state.decoyWinners.map(shortDisplayName).join(', ') + '  ➝  เปลี่ยนเป็น:';
    }
    if (namesEl) {
      namesEl.innerHTML = state.winners.map(function (w, idx) {
        var tag = (state.resolvedTwist === 'pair' && idx === state.winners.length - 1 && state.winners.length > 1) ? ' (คู่หูผู้ช่วย)' : '';
        var meta = w.isCustom ? '' : (' <small>' + esc(w.classroom || '') + (w.student_no ? ' เลขที่ ' + w.student_no : '') + '</small>');
        return '<div class="rnd-win-chip">' + esc(fullDisplayName(w)) + tag + meta + '</div>';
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
    var skipBtn = document.getElementById('rnd-btn-skip');
    var busy = state.phase === 'running' || state.phase === 'reveal';
    if (btn) {
      btn.disabled = busy;
      btn.textContent = state.phase === 'reveal' ? '🎉 เฉลยแล้ว…' : busy ? '⏳ กำลังลุ้น…' : '▶ เริ่มสุ่ม (Space)';
    }
    if (skipBtn) {
      skipBtn.hidden = state.phase !== 'running';
    }
  }

  function splitIntoGroups() {
    rebuildRoster();
    var list = state.allRoster.filter(function (s) { return !state.excludedKeys[s.key]; });
    if (!list.length) { setStatus('ยังไม่มีรายชื่อสำหรับแบ่งกลุ่ม'); return; }
    var g = Math.max(2, Math.min(8, Number(state.groupCount) || 3));
    var shuffled = shuffle(list);
    var buckets = Array.from({ length: g }, function () { return []; });
    shuffled.forEach(function (s, idx) { buckets[idx % g].push(s); });
    state.groups = buckets;
    renderGroupsOut();
    setStatus('แบ่งเป็น ' + g + ' กลุ่มเรียบร้อย (' + list.length + ' คน)');
  }

  function renderGroupsOut() {
    var wrap = document.getElementById('rnd-groups-out');
    if (!wrap) return;
    if (!state.groups || !state.groups.length) { wrap.innerHTML = ''; wrap.hidden = true; return; }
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
    sel.innerHTML = '<option value="ALL">ทุกชั้นที่กำลังเรียน</option>'
      + rooms.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('');
    if (state.classroom !== 'ALL' && rooms.indexOf(state.classroom) === -1) state.classroom = 'ALL';
    sel.value = state.classroom;
  }

  function renderModeTabs() {
    var packWrap = document.getElementById('rnd-pack-switch');
    if (packWrap) {
      packWrap.querySelectorAll('[data-rnd-pack]').forEach(function (b) {
        b.classList.toggle('active', b.dataset.rndPack === state.modePack);
      });
    }
    var wrap = document.getElementById('rnd-mode-bar');
    if (!wrap) return;
    var visible = MODES.filter(function (m) { return m.pack === state.modePack; });
    wrap.innerHTML = visible.map(function (m) {
      var active = m.id === state.mode;
      return '<button type="button" class="rnd-mode-btn' + (active ? ' active' : '') + '" data-rnd-mode="' + m.id + '"'
        + (active ? ' style="--mode-accent:' + m.accent + ';" aria-pressed="true"' : ' aria-pressed="false"') + '>'
        + '<span aria-hidden="true">' + m.icon + '</span> ' + esc(m.label)
        + (modeHas3D(m.id) ? ' <span class="rnd-mode-3d-tag">3D</span>' : '') + '</button>';
    }).join('');
    wrap.querySelectorAll('[data-rnd-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.phase === 'running' || state.phase === 'reveal') return;
        state.mode = btn.dataset.rndMode;
        state.phase = 'idle';
        state.confetti = [];
        state.scene3DDirty = true;
        clearCutscene();
        hideWinnerOverlay();
        savePrefs();
        syncCanvasSize();
        state.scene = buildScene(state.mode, Math.max(320, state.cw), Math.max(240, state.ch));
        sync3DToggleUI();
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

  function clampSpeedMs(ms) {
    var n = Math.round(Number(ms) || 8000);
    return Math.max(1000, Math.min(600000, n));
  }

  function syncSpeedUI() {
    var ms = clampSpeedMs(state.speedMs);
    var isMin = state.speedUnit === 'min';
    var val = isMin ? Math.max(1, Math.min(10, Math.round(ms / 60000))) : Math.max(1, Math.min(60, Math.round(ms / 1000)));
    var inp = document.getElementById('rnd-speed-inp');
    if (inp) {
      inp.min = '1';
      inp.max = isMin ? '10' : '60';
      if (Number(inp.value) !== val) inp.value = String(val);
    }
    document.querySelectorAll('.rnd-unit-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.rndUnit === state.speedUnit);
    });
    var presets = document.getElementById('rnd-time-presets');
    if (presets) {
      presets.hidden = isMin;
    }
    document.querySelectorAll('.rnd-tp-btn').forEach(function (b) {
      b.classList.toggle('active', !isMin && Number(b.dataset.rndSec) === val);
    });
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
    var twistSel = document.getElementById('rnd-twist-sel');
    if (twistSel) twistSel.value = state.twistMode;
    syncSpeedUI();
    sync3DToggleUI();
  }

  function toggleFullscreen() {
    var stage = document.getElementById('rnd-stage-shell');
    if (!stage) return;
    try {
      if (!document.fullscreenElement && stage.requestFullscreen) stage.requestFullscreen().catch(function () {});
      else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } catch (e) {}
  }

  function bindEvents() {
    var packWrap = document.getElementById('rnd-pack-switch');
    if (packWrap) {
      packWrap.querySelectorAll('[data-rnd-pack]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (state.phase === 'running' || state.phase === 'reveal') return;
          var nextPack = btn.dataset.rndPack === 'wild' ? 'wild' : 'classic';
          if (nextPack === state.modePack) return;
          state.modePack = nextPack;
          var firstInPack = MODES.find(function (m) { return m.pack === nextPack; });
          if (firstInPack) state.mode = firstInPack.id;
          state.phase = 'idle'; state.confetti = []; hideWinnerOverlay(); savePrefs();
          syncCanvasSize(); state.scene = buildScene(state.mode, Math.max(320, state.cw), Math.max(240, state.ch));
          renderModeTabs();
          var hint = document.getElementById('rnd-mode-hint');
          if (hint && firstInPack) hint.textContent = firstInPack.hint;
        });
      });
    }

    var btnSpin = document.getElementById('rnd-btn-spin');
    if (btnSpin) btnSpin.addEventListener('click', startSpin);

    var btnSkip = document.getElementById('rnd-btn-skip');
    if (btnSkip) btnSkip.addEventListener('click', function () {
      if (state.phase !== 'running') return;
      enterRevealPhase(Math.max(320, state.cw), Math.max(240, state.ch));
    });

    var btnAgain = document.getElementById('rnd-win-again');
    if (btnAgain) btnAgain.addEventListener('click', function () { cancelRevealTimer(); hideWinnerOverlay(); state.phase = 'idle'; startSpin(); });

    var btnCloseWin = document.getElementById('rnd-win-close');
    if (btnCloseWin) btnCloseWin.addEventListener('click', function () { cancelRevealTimer(); hideWinnerOverlay(); state.phase = 'idle'; state.scene = null; updateControlsDisabled(); });

    var speedInp = document.getElementById('rnd-speed-inp');
    if (speedInp) {
      syncSpeedUI();
    sync3DToggleUI();
      speedInp.addEventListener('change', function () {
        var isMin = state.speedUnit === 'min';
        var maxV = isMin ? 10 : 60;
        var v = Math.max(1, Math.min(maxV, Math.round(Number(speedInp.value) || (isMin ? 1 : 8))));
        state.speedMs = isMin ? v * 60000 : v * 1000;
        speedInp.value = String(v);
        syncSpeedUI();
    sync3DToggleUI();
        savePrefs();
      });
    }
    document.querySelectorAll('.rnd-unit-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextUnit = btn.dataset.rndUnit === 'min' ? 'min' : 'sec';
        if (nextUnit === state.speedUnit) return;
        state.speedUnit = nextUnit;
        state.speedMs = nextUnit === 'min' ? 60000 : 8000;
        syncSpeedUI();
    sync3DToggleUI();
        savePrefs();
      });
    });
    document.querySelectorAll('.rnd-tp-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sec = Math.max(1, Math.min(60, Number(btn.dataset.rndSec) || 8));
        state.speedUnit = 'sec';
        state.speedMs = sec * 1000;
        syncSpeedUI();
    sync3DToggleUI();
        savePrefs();
      });
    });

    var roomSel = document.getElementById('rnd-room-sel');
    if (roomSel) roomSel.addEventListener('change', function () {
      cancelRevealTimer();
      state.classroom = roomSel.value;
      state.pickedKeys = {}; state.excludedKeys = {};
      savePrefs(); hideWinnerOverlay(); state.phase = 'idle'; updateControlsDisabled();
      rebuildRoster(); state.scene = null; renderRosterDrawer();
    });

    var sourceSel = document.getElementById('rnd-source-sel');
    if (sourceSel) {
      sourceSel.value = state.source;
      sourceSel.addEventListener('change', function () {
        cancelRevealTimer();
        state.source = sourceSel.value;
        state.pickedKeys = {}; state.excludedKeys = {};
        savePrefs(); hideWinnerOverlay(); state.phase = 'idle'; updateControlsDisabled();
        rebuildRoster(); state.scene = null; renderRosterDrawer();
      });
    }

    var customTa = document.getElementById('rnd-custom-text');
    if (customTa) {
      customTa.value = state.customText;
      customTa.addEventListener('input', function () {
        state.customText = customTa.value;
        savePrefs(); rebuildRoster(); state.scene = null; renderRosterDrawer();
      });
    }

    var pickSel = document.getElementById('rnd-pick-count');
    if (pickSel) {
      pickSel.value = String(state.pickCount);
      pickSel.addEventListener('change', function () { state.pickCount = Number(pickSel.value) || 1; savePrefs(); });
    }

    var twistSel = document.getElementById('rnd-twist-sel');
    if (twistSel) {
      twistSel.value = state.twistMode;
      twistSel.addEventListener('change', function () {
        cancelRevealTimer();
        state.twistMode = TWIST_LABELS[twistSel.value] ? twistSel.value : 'normal';
        savePrefs();
      });
    }

    var noRep = document.getElementById('rnd-no-repeat');
    if (noRep) {
      noRep.checked = state.noRepeat;
      noRep.addEventListener('change', function () {
        state.noRepeat = noRep.checked; savePrefs(); rebuildRoster(); state.scene = null; renderRosterDrawer();
      });
    }

    var btnResetPicked = document.getElementById('rnd-btn-reset-picked');
    if (btnResetPicked) btnResetPicked.addEventListener('click', function () {
      cancelRevealTimer();
      state.pickedKeys = {}; hideWinnerOverlay(); state.phase = 'idle'; updateControlsDisabled();
      rebuildRoster(); state.scene = null; renderRosterDrawer();
      setStatus('รีเซ็ตรายชื่อที่สุ่มแล้วเรียบร้อย');
    });

    var btnSound = document.getElementById('rnd-btn-sound');
    if (btnSound) btnSound.addEventListener('click', function () {
      state.soundOn = !state.soundOn; savePrefs();
      btnSound.textContent = state.soundOn ? '🔊 เสียง' : '🔇 ปิดเสียง';
      if (state.soundOn) playTone(660, 0.08, 'triangle', 0.07);
    });

    var btn3D = document.getElementById('rnd-btn-3d');
    if (btn3D) btn3D.addEventListener('click', function () {
      if (!modeHas3D(state.mode) || state.engine3DState === 'failed') return;
      state.enable3D = !state.enable3D;
      state.scene3DDirty = true;
      savePrefs();
      if (state.enable3D) ensure3DEngine();
      sync3DToggleUI();
    });

    var winCard = document.getElementById('rnd-winner-card');
    if (winCard) {
      winCard.addEventListener('pointermove', function (ev) {
        var r = winCard.getBoundingClientRect();
        var nx = ((ev.clientX - r.left) / Math.max(1, r.width)) - 0.5;
        var ny = ((ev.clientY - r.top) / Math.max(1, r.height)) - 0.5;
        winCard.style.transform = 'rotateY(' + (nx * 14).toFixed(2) + 'deg) rotateX(' + (-ny * 12).toFixed(2) + 'deg)';
      });
      winCard.addEventListener('pointerleave', function () {
        winCard.style.transform = '';
      });
    }

    var btnFs = document.getElementById('rnd-btn-fs');
    if (btnFs) btnFs.addEventListener('click', toggleFullscreen);

    var grpCount = document.getElementById('rnd-group-count');
    if (grpCount) {
      grpCount.value = String(state.groupCount);
      grpCount.addEventListener('change', function () { state.groupCount = Number(grpCount.value) || 3; savePrefs(); });
    }

    var btnSplit = document.getElementById('rnd-btn-split');
    if (btnSplit) btnSplit.addEventListener('click', splitIntoGroups);

    document.addEventListener('keydown', function (ev) {
      var panel = document.getElementById('tab-randomizer');
      if (!panel || panel.hidden) return;
      if (ev.code === 'Escape') {
        var box = document.getElementById('rnd-winner-overlay');
        if (box && !box.hidden) { hideWinnerOverlay(); state.phase = 'idle'; state.scene = null; }
        return;
      }
      if (ev.code !== 'Space') return;
      var tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      ev.preventDefault();
      startSpin();
    });

    global.addEventListener('resize', function () {
      syncCanvasSize();
      if (global.AcademicRandomizer3D && state.engine3DState === 'ready') {
        global.AcademicRandomizer3D.resize();
      }
    });
    document.addEventListener('fullscreenchange', function () {
      setTimeout(function () {
        syncCanvasSize();
        if (global.AcademicRandomizer3D && state.engine3DState === 'ready') {
          global.AcademicRandomizer3D.resize();
        }
      }, 80);
    });

    global.addEventListener('academic:statechange', function () {
      if (!state.initialized) return;
      renderRoomOptions(); rebuildRoster(); state.scene = null; renderRosterDrawer();
    });

    var lastShake = 0;
    global.addEventListener('devicemotion', function (ev) {
      if (state.mode !== 'siamsi' || state.phase === 'running' || state.phase === 'reveal') return;
      var panel = document.getElementById('tab-randomizer');
      if (!panel || panel.hidden) return;
      var acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      var mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
      if (mag > 32 && Date.now() - lastShake > 1500) { lastShake = Date.now(); startSpin(); }
    });
  }

  function init() {
    if (state.initialized) { refreshAll(); return; }
    state.initialized = true;
    loadPrefs();
    bindEvents();
    refreshAll();
    startLoop();
  }

  global.AcademicRandomizer = { init: init, refresh: refreshAll, MODES: MODES };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
