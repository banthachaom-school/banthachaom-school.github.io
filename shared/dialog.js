// Shared accessible confirm/prompt dialogs (Promise-based, XSS-safe via textContent)
(function () {
  function openDialog(opts, withInput) {
    return new Promise(function (resolve) {
      if (!document.body) {
        resolve(withInput ? null : false);
        return;
      }

      var backdrop = document.createElement('div');
      backdrop.className = 'school-dlg-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');

      var card = document.createElement('div');
      card.className = 'school-dlg';

      var title = document.createElement('h2');
      title.className = 'school-dlg-title';
      title.textContent = String((opts && opts.title) || (withInput ? 'กรอกข้อมูล' : 'ยืนยันรายการ'));
      card.appendChild(title);

      if (opts && opts.message) {
        var msg = document.createElement('p');
        msg.className = 'school-dlg-msg';
        msg.textContent = String(opts.message);
        card.appendChild(msg);
      }

      var input = null;
      if (withInput) {
        input = document.createElement('input');
        input.className = 'school-dlg-input';
        input.type = (opts && opts.inputType) || 'text';
        if (opts && opts.inputMode) input.inputMode = opts.inputMode;
        input.placeholder = String((opts && opts.placeholder) || '');
        input.value = String((opts && opts.defaultValue) || '');
        input.setAttribute('aria-label', String((opts && opts.inputLabel) || title.textContent));
        card.appendChild(input);
      }

      var actions = document.createElement('div');
      actions.className = 'school-dlg-actions';

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'school-dlg-btn';
      cancelBtn.textContent = String((opts && opts.cancelText) || 'ยกเลิก');

      var okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'school-dlg-btn ' + (opts && opts.danger ? 'is-danger' : 'is-primary');
      okBtn.textContent = String((opts && opts.confirmText) || 'ตกลง');

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      card.appendChild(actions);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);

      var settled = false;
      function close(result) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKey);
        backdrop.classList.remove('is-open');
        setTimeout(function () {
          if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        }, 180);
        resolve(result);
      }

      function onKey(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          close(withInput ? null : false);
        } else if (e.key === 'Enter' && withInput && document.activeElement === input) {
          e.preventDefault();
          close(input.value);
        }
      }

      cancelBtn.addEventListener('click', function () { close(withInput ? null : false); });
      okBtn.addEventListener('click', function () { close(withInput ? input.value : true); });
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) close(withInput ? null : false);
      });
      document.addEventListener('keydown', onKey);

      requestAnimationFrame(function () {
        backdrop.classList.add('is-open');
        if (input) {
          input.focus();
          if (input.select) input.select();
        } else {
          okBtn.focus();
        }
      });
    });
  }

  window.schoolConfirm = function (opts) {
    return openDialog(typeof opts === 'string' ? { message: opts } : opts, false);
  };
  window.schoolPrompt = function (opts) {
    return openDialog(typeof opts === 'string' ? { message: opts } : opts, true);
  };
})();
