(function(global) {
  'use strict';

  function getPhase(date) {
    var h = (date || new Date()).getHours();
    if (h >= 5 && h < 12) return 'morning';
    if (h >= 12 && h < 17) return 'afternoon';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }

  function sync(date) {
    var phase = getPhase(date);
    if (global.document && global.document.documentElement) {
      global.document.documentElement.dataset.timePhase = phase;
    }
    return phase;
  }

  var timerId = null;

  function startAuto(intervalMs) {
    stopAuto();
    if (global.document) {
      timerId = global.setInterval(sync, intervalMs || 60000);
    }
  }

  function stopAuto() {
    if (timerId !== null) {
      global.clearInterval(timerId);
      timerId = null;
    }
  }

  if (global.document) {
    sync();
    startAuto(60000);
  }

  global.SchoolTimePhase = Object.freeze({
    getPhase: getPhase,
    sync: sync,
    startAuto: startAuto,
    stopAuto: stopAuto
  });
})(typeof window !== 'undefined' ? window : globalThis);
