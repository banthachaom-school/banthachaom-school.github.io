/* ============================================================================
   Suan Cha-om Interactive Engine (shared/chaom-garden.js)
   - Motion-safe toggle ("✦ ลูกเล่น: เปิด/ปิด") + prefers-reduced-motion
   - Nong Cha-om 3D multi-pose mascot controller (wave / book / savings / night / cheer)
   - 3D card tilt (desktop fine pointer) + scroll-compact header + savings count-up
   ============================================================================ */
(function (global) {
  'use strict';

  var EFFECTS_KEY = 'schoolPortalEffects';
  var BASE_PREFIX = '';

  function detectBasePrefix() {
    if (!global.document) return '';
    var scripts = global.document.getElementsByTagName('script');
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute('src') || '';
      if (src.indexOf('shared/chaom-garden.js') !== -1) {
        return src.split('shared/chaom-garden.js')[0];
      }
    }
    return '';
  }

  function prefersReducedMotion() {
    try {
      return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function isEffectsEnabled() {
    var stored = null;
    try { stored = global.localStorage.getItem(EFFECTS_KEY); } catch (e) {}
    if (stored === 'off') return false;
    if (stored === 'on') return true;
    return !prefersReducedMotion();
  }

  function applyEffectsState(enabled) {
    if (!global.document || !global.document.documentElement) return;
    global.document.documentElement.classList.toggle('reduced-effects', !enabled);
    var btn = global.document.getElementById('effects-toggle-btn');
    if (btn) {
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      var label = btn.querySelector('.effects-label');
      if (label) label.textContent = enabled ? 'ลูกเล่น: เปิด' : 'ลูกเล่น: ปิด';
      btn.title = enabled ? 'ปิดลูกเล่นและแอนิเมชัน' : 'เปิดลูกเล่นและแอนิเมชัน';
    }
  }

  function toggleEffects() {
    var next = !isEffectsEnabled();
    try { global.localStorage.setItem(EFFECTS_KEY, next ? 'on' : 'off'); } catch (e) {}
    applyEffectsState(next);
    return next;
  }

  var POSE_FILES = {
    wave: 'assets/mascot/chaom-wave.webp',
    book: 'assets/mascot/chaom-book.webp',
    savings: 'assets/mascot/chaom-savings.webp',
    night: 'assets/mascot/chaom-night.webp',
    cheer: 'assets/mascot/chaom-cheer.webp'
  };

  function getPoseUrl(pose) {
    var rel = POSE_FILES[pose] || POSE_FILES.wave;
    return BASE_PREFIX + rel;
  }

  function setPose(pose, message) {
    if (!global.document) return;
    var img = global.document.getElementById('chaom-mascot-img');
    var bubble = global.document.getElementById('chaom-bubble');
    var url = getPoseUrl(pose);
    if (img && img.getAttribute('data-pose') !== pose) {
      img.setAttribute('data-pose', pose);
      img.src = url;
      if (isEffectsEnabled()) {
        img.classList.remove('chaom-pop');
        void img.offsetWidth;
        img.classList.add('chaom-pop');
      }
    }
    if (bubble && typeof message === 'string' && message) {
      bubble.textContent = message;
    }
  }

  function getDefaultPoseAndMessage() {
    var dark = global.document && global.document.documentElement.classList.contains('dark-mode');
    var hour = new Date().getHours();
    if (dark || hour >= 21 || hour < 5) {
      return { pose: 'night', message: 'ดึกแล้วนะครับ พักสายตาบ้างนะ' };
    }
    if (hour >= 5 && hour < 12) {
      return { pose: 'wave', message: 'อรุณสวัสดิ์ครับ! วันนี้เริ่มงานฝ่ายไหนดี?' };
    }
    if (hour >= 12 && hour < 17) {
      return { pose: 'wave', message: 'สู้ๆ ช่วงบ่ายครับ! เลือกฝ่ายงานด้านล่างได้เลย' };
    }
    return { pose: 'wave', message: 'สวัสดีตอนเย็นครับ! ตรวจงานก่อนกลับบ้านกันนะ' };
  }

  function resetPose() {
    var def = getDefaultPoseAndMessage();
    setPose(def.pose, def.message);
  }

  function celebrate(message) {
    setPose('cheer', message || 'เย้! เรียบร้อยครบทุกอย่างแล้วครับ!');
    if (!isEffectsEnabled() || !global.document) return;
    var host = global.document.body;
    if (!host) return;
    var wrap = global.document.createElement('div');
    wrap.className = 'chaom-confetti-layer';
    wrap.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 14; i++) {
      var leaf = global.document.createElement('span');
      leaf.className = 'chaom-leaf-particle';
      leaf.style.left = (12 + Math.random() * 76).toFixed(1) + '%';
      leaf.style.animationDelay = (Math.random() * 0.45).toFixed(2) + 's';
      leaf.style.setProperty('--drift', ((Math.random() - 0.5) * 90).toFixed(0) + 'px');
      wrap.appendChild(leaf);
    }
    host.appendChild(wrap);
    global.setTimeout(function () {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }, 2400);
  }

  function animateAmount(el, targetNumber, suffix) {
    if (!el) return;
    var val = Number(targetNumber);
    if (!isFinite(val)) return;
    var unit = typeof suffix === 'string' ? suffix : ' บาท';
    if (!isEffectsEnabled()) {
      el.textContent = val.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + unit;
      return;
    }
    var start = null;
    var duration = 620;
    function step(ts) {
      if (!start) start = ts;
      var t = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      var current = val * eased;
      el.textContent = current.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + unit;
      if (t < 1) global.requestAnimationFrame(step);
    }
    global.requestAnimationFrame(step);
  }

  function wirePortalInteractions() {
    if (!global.document) return;
    BASE_PREFIX = detectBasePrefix();
    applyEffectsState(isEffectsEnabled());
    resetPose();

    var toggleBtn = global.document.getElementById('effects-toggle-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', toggleEffects);
    }

    // Scroll-compact header
    var header = global.document.getElementById('site-header');
    if (header) {
      var onScroll = function () {
        header.classList.toggle('header-scrolled', (global.scrollY || 0) > 28);
      };
      global.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    // Mascot tap-for-tip
    var mascotBtn = global.document.getElementById('chaom-mascot-btn');
    if (mascotBtn) {
      var tips = [
        { pose: 'wave', msg: 'แตะการ์ดฝ่ายงานด้านล่างเพื่อเปิดระบบได้ทันทีเลยครับ!' },
        { pose: 'book', msg: 'ฝ่ายวิชาการมีระบบจัดตารางสอนและสอนแทน 1-Tap ด้วยนะ' },
        { pose: 'savings', msg: 'ผู้ปกครองเช็กยอดออมทรัพย์ด้วยเลขประจำตัวนักเรียนได้เลยครับ' },
        { pose: 'cheer', msg: 'ถ้าอยากพักสายตา ลองกดปุ่มโหมดกลางคืนด้านบนดูนะครับ' }
      ];
      var tipIdx = 0;
      mascotBtn.addEventListener('click', function () {
        var t = tips[tipIdx % tips.length];
        tipIdx++;
        setPose(t.pose, t.msg);
      });
    }

    // Department card hover -> Mascot pose + gentle 3D tilt (desktop fine pointer)
    var deptReaction = {
      academic:  { pose: 'book',    msg: 'ฝ่ายวิชาการ: ทะเบียนนักเรียน จัดตารางสอน และสอนแทนครับ' },
      general:   { pose: 'wave',    msg: 'ฝ่ายทั่วไป: งานสารบรรณ ค่ารถรับ-ส่ง และดูแลนักเรียนครับ' },
      personnel: { pose: 'wave',    msg: 'ฝ่ายบุคคล: ลงเวลาปฏิบัติงานและดูสถิติการมาปฏิบัติราชการครับ' },
      budget:    { pose: 'savings', msg: 'ฝ่ายงบประมาณ: การเงิน พัสดุ และออมทรัพย์นักเรียนครับ' }
    };

    var cards = global.document.querySelectorAll('.department-card[data-department-choice]');
    var canHover = global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches;

    cards.forEach(function (card) {
      var dept = card.getAttribute('data-department-choice');
      var react = deptReaction[dept];
      if (react) {
        card.addEventListener('mouseenter', function () { setPose(react.pose, react.msg); });
        card.addEventListener('focus', function () { setPose(react.pose, react.msg); });
        card.addEventListener('mouseleave', function () {
          card.style.removeProperty('--tilt-x');
          card.style.removeProperty('--tilt-y');
          resetPose();
        });
      }
      if (canHover) {
        card.addEventListener('mousemove', function (e) {
          if (!isEffectsEnabled()) return;
          var r = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width;
          var py = (e.clientY - r.top) / r.height;
          var rx = ((0.5 - py) * 7).toFixed(2) + 'deg';
          var ry = ((px - 0.5) * 7).toFixed(2) + 'deg';
          card.style.setProperty('--tilt-x', rx);
          card.style.setProperty('--tilt-y', ry);
          card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
          card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        });
      }
    });

    // Theme observer so Nong Cha-om switches to lantern pose in Dark Mode
    if (global.MutationObserver) {
      var obs = new global.MutationObserver(function () { resetPose(); });
      obs.observe(global.document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', wirePortalInteractions);
    } else {
      wirePortalInteractions();
    }
  }

  global.ChaomMascot = Object.freeze({
    isEffectsEnabled: isEffectsEnabled,
    toggleEffects: toggleEffects,
    setPose: setPose,
    resetPose: resetPose,
    celebrate: celebrate,
    animateAmount: animateAmount,
    getPoseUrl: getPoseUrl
  });
})(typeof window !== 'undefined' ? window : globalThis);
