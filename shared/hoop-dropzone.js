/* ============================================================================
   shared/hoop-dropzone.js — Playful Basketball Hoop File Upload Decorator
   Attaches cleanly to any existing file input / drop zone WITHOUT breaking
   native change/drop handlers. CSP-safe, zero dependencies, respects
   prefers-reduced-motion.
   ============================================================================ */
(function (global) {
  'use strict';

  var HOOP_SVG =
    '<div class="hoop-stage" aria-hidden="true">' +
      '<svg class="hoop-svg" viewBox="0 0 120 74" width="96" height="59">' +
        '<rect x="18" y="4" width="84" height="40" rx="6" fill="rgba(255,253,247,0.9)" stroke="rgba(47,74,42,0.28)" stroke-width="2"/>' +
        '<rect x="44" y="20" width="32" height="22" rx="2" fill="none" stroke="#c8643b" stroke-width="2"/>' +
        '<line x1="42" y1="43" x2="78" y2="43" stroke="#c8643b" stroke-width="4" stroke-linecap="round"/>' +
        '<path class="hoop-net" d="M44 45 L49 69 M52 45 L55 69 M60 45 L60 69 M68 45 L65 69 M76 45 L71 69 M46 53 L74 53 M48 61 L72 61" stroke="rgba(47,74,42,0.38)" stroke-width="1.4" fill="none"/>' +
      '</svg>' +
      '<span class="hoop-score" data-hoop-score>+1</span>' +
      '<span class="hoop-ball" data-hoop-ball>📄</span>' +
    '</div>';

  function reduceMotion() {
    try { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return false; }
  }

  function triggerDunk(host, count) {
    if (!host) return;
    var score = host.querySelector('[data-hoop-score]');
    var ball = host.querySelector('[data-hoop-ball]');
    if (score) score.textContent = '+' + (count > 0 ? count : 1);
    host.classList.remove('hoop-dunking');
    void host.offsetWidth; // restart CSS animation
    host.classList.add('hoop-dunking');
    if (reduceMotion() && ball) {
      host.classList.remove('hoop-dunking');
      return;
    }
    setTimeout(function () {
      host.classList.remove('hoop-dunking');
    }, 900);
  }

  function attach(zoneEl, inputEl) {
    if (!zoneEl || zoneEl.dataset.hoopAttached) return;
    zoneEl.dataset.hoopAttached = '1';
    zoneEl.classList.add('hoop-dz');

    var holder = document.createElement('div');
    holder.innerHTML = HOOP_SVG;
    var stage = holder.firstChild;
    zoneEl.insertBefore(stage, zoneEl.firstChild);

    if (inputEl) {
      inputEl.addEventListener('change', function () {
        var n = (inputEl.files && inputEl.files.length) || 0;
        if (n > 0) triggerDunk(zoneEl, n);
      });
    }
    zoneEl.addEventListener('dragover', function () { zoneEl.classList.add('hoop-drag'); });
    zoneEl.addEventListener('dragleave', function () { zoneEl.classList.remove('hoop-drag'); });
    zoneEl.addEventListener('drop', function (ev) {
      zoneEl.classList.remove('hoop-drag');
      var n = (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length) || 1;
      triggerDunk(zoneEl, n);
    });
  }

  function autoInit() {
    attach(document.getElementById('dropZone'), document.getElementById('fileInput'));
    var qinfo = document.getElementById('qinfo-file-input');
    if (qinfo && qinfo.closest('.alert-box')) {
      attach(qinfo.closest('.alert-box'), qinfo);
    }
  }

  global.HoopDropzone = { attach: attach, dunk: triggerDunk, autoInit: autoInit };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit);
  else autoInit();
})(window);
