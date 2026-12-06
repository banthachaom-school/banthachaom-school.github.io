(() => {
  const enabled = document.documentElement.dataset.portalAdminApi === 'enabled';
  const portalUrl = new URL('../',document.currentScript.src).href;
  const refreshers = new Set();
  const sessionErrors = new Set(['AUTH_REQUIRED','mfa_required','budget_account_not_active','portal_admin_required']);
  const errors = new Map([
    ['AUTH_REQUIRED','กรุณาเข้าสู่ระบบด้วยบัญชี Google'],
    ['portal_admin_required','บัญชีนี้ไม่มีสิทธิ์จัดการ Portal'],
    ['budget_account_not_active','บัญชีหรือเซสชันนี้ยังใช้งานไม่ได้'],
    ['mfa_required','กรุณายืนยันตัวตนสองขั้นก่อนบันทึก'],
    ['invalid_portal_directory_photo','รูปถ่ายไม่ตรงตามรูปแบบหรือขนาดที่รองรับ'],
    ['invalid_portal_directory_fields','กรุณาตรวจชื่อ ตำแหน่ง และข้อมูลทำเนียบ'],
    ['portal_directory_changed','ข้อมูลทำเนียบเปลี่ยนแล้ว กรุณาโหลดรายการล่าสุด'],
    ['portal_system_status_changed','สถานะระบบเปลี่ยนแล้ว กรุณาโหลดล่าสุด']
  ]);
  const message = error => errors.get(error.code) || errors.get(error.message) || 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
  async function rpc(name,args) {
    try { return await SchoolAuth.callRpc(name,args,'api'); }
    catch (error) {
      if (sessionErrors.has(error.code) || sessionErrors.has(error.message)) {
        for (const refresh of refreshers) void refresh();
      }
      throw error;
    }
  }

  function mount(container, onState) {
    const state = document.createElement('p');
    state.setAttribute('role','status');
    const signIn = document.createElement('button');
    signIn.type = 'button';
    signIn.textContent = 'เข้าสู่ระบบด้วย Google';
    signIn.hidden = true;
    const factor = document.createElement('select');
    factor.setAttribute('aria-label','บัญชีในแอป Authenticator');
    const code = document.createElement('input');
    code.inputMode = 'numeric';
    code.autocomplete = 'one-time-code';
    code.maxLength = 6;
    code.setAttribute('aria-label','รหัส 6 หลักจาก Authenticator');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'ยืนยันตัวตนสองขั้น';
    const form = document.createElement('form');
    form.hidden = true;
    form.append(factor,code,submit);
    container.append(state,signIn,form);

    let run = 0;
    async function refresh() {
      const version = ++run;
      onState(false);
      state.textContent = 'กำลังตรวจสิทธิ์';
      form.hidden = true;
      signIn.hidden = true;
      try {
        const session = await SchoolAuth.getSession();
        if (version !== run) return;
        if (!session) {
          signIn.hidden = false;
          state.textContent = 'กรุณาเข้าสู่ระบบด้วยบัญชี Google';
          return;
        }
        const caps = await SchoolAuth.callRpc('gw_budget_read',{p_resource:'capabilities'},'api');
        if (version !== run) return;
        const canWrite = caps.staff_write === true;
        onState(canWrite);
        state.textContent = canWrite ? 'พร้อมจัดการด้วยบัญชี Google' : 'บัญชีนี้ไม่มีสิทธิ์จัดการ Portal';
        if (!caps.admin_mfa_pending) return;
        const factors = await SchoolAuth.listTotpFactors();
        if (version !== run) return;
        factor.replaceChildren(...factors.map(item=>new Option(item.friendly_name || 'Authenticator',item.id)));
        form.hidden = !factors.length;
        state.textContent = factors.length ? 'กรุณากรอกรหัสจาก Authenticator'
          : 'กรุณาตั้งค่า Authenticator ในระบบการเงินและพัสดุก่อน';
      } catch (error) {
        if (version === run) state.textContent = message(error);
      }
    }

    signIn.addEventListener('click',async () => {
      // SchoolAuth navigates the top window. Both entry points return to Portal.
      try { await SchoolAuth.signInWithGoogle({redirectTo:portalUrl}); }
      catch (error) { state.textContent = message(error); }
    });
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (!/^\d{6}$/.test(code.value)) {
        state.textContent = 'กรุณากรอกรหัส 6 หลัก';
        return;
      }
      submit.disabled = true;
      try {
        await SchoolAuth.verifyTotp(factor.value,code.value);
        await refresh();
      } catch (error) {
        state.textContent = 'ยืนยันไม่ได้ กรุณาตรวจรหัสและลองใหม่';
      } finally {
        submit.disabled = false;
        code.value = '';
      }
    });
    window.addEventListener('school-auth-changed',refresh);
    refreshers.add(refresh);
    return refresh;
  }

  window.PortalAdminAuth = Object.freeze({enabled,mount,rpc,message});
})();
