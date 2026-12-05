(() => {
  const open = document.getElementById('budget-mfa-open');
  const dialog = document.getElementById('budget-mfa-dialog');
  const enroll = document.getElementById('budget-mfa-enroll');
  const form = document.getElementById('budget-mfa-form');
  const select = document.getElementById('budget-mfa-factor');
  const code = document.getElementById('budget-mfa-code');
  const status = document.getElementById('budget-mfa-status');
  const qr = document.getElementById('budget-mfa-qr');
  let pendingFactor;

  function showFactors(factors) {
    select.replaceChildren(...factors.map(factor =>
      new Option(factor.friendly_name || 'Authenticator', factor.id)
    ));
    form.hidden = !factors.length;
    enroll.hidden = !!factors.length;
  }

  open.addEventListener('click', async () => {
    if (!budgetModeEnabled() || !BudgetActions.needsAdminMfa()) return;
    status.textContent = 'กำลังตรวจรายการ Authenticator';
    document.getElementById('budget-mfa-form').hidden = true;
    enroll.hidden = true;
    dialog.showModal();
    try {
      const factors = await SchoolAuth.listTotpFactors();
      if (!dialog.open) return;
      showFactors(pendingFactor ? [pendingFactor, ...factors] : factors);
      if (pendingFactor) {
        qr.src = pendingFactor.image;
        qr.hidden = false;
      }
      status.textContent = pendingFactor ? 'สแกน QR แล้วกรอกรหัสจากแอป' : '';
    } catch (error) {
      status.textContent = error.message;
    }
  });

  enroll.addEventListener('click', async () => {
    enroll.disabled = true;
    try {
      const factor = await SchoolAuth.enrollTotp();
      const value = factor.totp?.qr_code || '';
      const image = value.startsWith('data:image/svg+xml,') || value.startsWith('data:image/svg+xml;')
        ? value : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(value);
      if (!value) throw new Error('ไม่พบ QR สำหรับ Authenticator');
      pendingFactor = { id: factor.id, friendly_name: 'Authenticator ที่เพิ่งเพิ่ม', image };
      if (!dialog.open) return;
      qr.src = image;
      qr.hidden = false;
      showFactors([pendingFactor]);
      status.textContent = 'สแกน QR แล้วกรอกรหัสจากแอป';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      enroll.disabled = false;
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      await SchoolAuth.verifyTotp(select.value, code.value);
      pendingFactor = null;
      await BudgetActions.loadCapabilities();
      applyModulePermissionUI();
      dialog.close();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      code.value = '';
      submit.disabled = false;
    }
  });

  dialog.addEventListener('close', () => {
    code.value = '';
    qr.removeAttribute('src');
    qr.hidden = true;
  });
})();
