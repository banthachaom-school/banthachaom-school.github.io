// Shared toast helper — window.schoolToast(message, type, durationMs)
// type: '' | 'info' | 'ok' | 'err'
(function () {
  var _timer = null;

  function ensureEl() {
    var el = document.getElementById('school-toast');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'school-toast';
    el.className = 'school-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
    return el;
  }

  window.schoolToast = function (msg, type, durationMs, opts) {
    if (!document.body) return;
    var el = ensureEl();
    var kind = type === 'ok' ? ' is-ok' : (type === 'err' ? ' is-err' : '');
    var pos = opts && opts.position === 'top' ? ' is-top' : '';
    var ms = typeof durationMs === 'number' && durationMs > 0 ? durationMs : (type === 'err' ? 3200 : 2600);
    el.textContent = String(msg == null ? '' : msg);
    el.className = 'school-toast' + pos + kind;
    // Force reflow so rapid consecutive toasts animate cleanly
    void el.offsetWidth;
    el.className = 'school-toast is-open' + pos + kind;
    clearTimeout(_timer);
    _timer = setTimeout(function () {
      el.className = 'school-toast' + pos + kind;
    }, ms);
  };
})();
