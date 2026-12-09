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
    ['portal_system_status_changed','สถานะระบบเปลี่ยนแล้ว กรุณาโหลดล่าสุด'],
    ['portal_block_changed','ข้อมูลการ์ดหน้าแรกเปลี่ยนแล้ว กรุณาโหลดล่าสุด'],
    ['invalid_portal_block_fields','กรุณาตรวจหัวข้อ ข้อความ และค่าที่กรอกให้ครบถ้วน'],
    ['invalid_portal_block_url','ลิงก์ปลายทางไม่ถูกต้อง (ใช้ https://... หรือพาธภายในระบบ)'],
    ['invalid_announcement_fields','กรุณากรอกหัวข้อและรายละเอียดประกาศให้ครบถ้วน'],
    ['invalid_announcement_command','คำสั่งจัดการประกาศไม่ถูกต้อง'],
    ['announcement_changed','ข้อมูลประกาศถูกแก้ไขจากที่อื่นแล้ว กรุณาโหลดรายการล่าสุด'],
    ['announcement_status_changed','สถานะประกาศเปลี่ยนไปแล้ว กรุณาโหลดรายการล่าสุด'],
    ['announcement_image_retired','ไฟล์รูปภาพนี้ถูกยกเลิกใช้งานแล้ว กรุณาเลือกรูปใหม่'],
    ['announcement_image_missing','ไม่พบไฟล์รูปภาพบนระบบ กรุณาอัปโหลดใหม่อีกครั้ง']
  ]);
  const message = error => {
    if (!error) return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
    return errors.get(error.code) || errors.get(error.message) || 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
  };
  async function rpc(name,args) {
    try { return await SchoolAuth.callRpc(name,args,'api'); }
    catch (error) {
      if (sessionErrors.has(error.code) || sessionErrors.has(error.message)) {
        for (const refresh of refreshers) void refresh();
      }
      throw error;
    }
  }

  function mount(container, onState, { redirectTo = portalUrl, testEnrollment = false, allowEnrollment = false } = {}) {
    const canEnroll = Boolean(allowEnrollment || testEnrollment);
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
    code.placeholder = 'รหัส 6 หลัก';
    code.setAttribute('aria-label','รหัส 6 หลักจาก Authenticator');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'ยืนยันตัวตนสองขั้น';
    const form = document.createElement('form');
    form.hidden = true;
    form.append(factor,code,submit);
    container.append(state,signIn,form);
    const enroll = document.createElement('button');
    enroll.type = 'button';
    enroll.textContent = allowEnrollment ? 'ตั้งค่า Authenticator' : 'ตั้งค่า Authenticator สำหรับ TEST';
    enroll.hidden = true;
    const qr = document.createElement('img');
    qr.alt = 'QR สำหรับตั้งค่า Authenticator';
    qr.style.cssText = 'max-width:220px;width:100%;height:auto;border-radius:12px;margin:8px auto;display:block;background:#fff;padding:8px;';
    qr.hidden = true;
    if (canEnroll) container.append(enroll,qr);

    let run = 0;
    async function refresh() {
      const version = ++run;
      onState(false, { isAdmin: false, mfaPending: false });
      state.textContent = 'กำลังตรวจสิทธิ์';
      form.hidden = true;
      signIn.hidden = true;
      enroll.hidden = true;
      qr.hidden = true;
      qr.removeAttribute('src');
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
        const mfaPending = caps.admin_mfa_pending === true;
        const isAdmin = canWrite || mfaPending;
        onState(canWrite, { isAdmin, mfaPending });
        state.textContent = canWrite ? 'พร้อมจัดการด้วยบัญชีผู้ดูแล (ยืนยันตัวตนสองขั้นแล้ว)' : 'บัญชีนี้ไม่มีสิทธิ์จัดการ Portal';
        if (!mfaPending) return;
        const factors = await SchoolAuth.listTotpFactors();
        if (version !== run) return;
        factor.replaceChildren(...factors.map(item=>new Option(item.friendly_name || 'Authenticator',item.id)));
        factor.hidden = factors.length <= 1;
        form.hidden = !factors.length;
        enroll.hidden = !canEnroll || factors.length > 0;
        state.textContent = factors.length
          ? 'กรุณากรอกรหัส 6 หลักจากแอป Authenticator'
          : (canEnroll ? 'ยังไม่ได้ตั้งค่า Authenticator กดปุ่มด้านล่างเพื่อสแกน QR' : 'กรุณาตั้งค่า Authenticator ในระบบการเงินและพัสดุก่อน');
      } catch (error) {
        if (version === run) state.textContent = message(error);
      }
    }

    signIn.addEventListener('click',async () => {
      // SchoolAuth navigates the top window. Both entry points return to Portal.
      try { await SchoolAuth.signInWithGoogle({redirectTo}); }
      catch (error) { state.textContent = message(error); }
    });
    enroll.addEventListener('click',async () => {
      const version = run;
      enroll.disabled = true;
      try {
        const item = await SchoolAuth.enrollTotp();
        if (version !== run) return;
        const source = item.totp?.qr_code?.trim() ?? '';
        const dataPrefix = /^data:image\/svg\+xml(?:;charset=utf-8|;utf-8)?,/i;
        const svg = dataPrefix.test(source) ? source.replace(dataPrefix,'') : source;
        const imageUrl = /<svg(?:\s|>)/i.test(svg)
          ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
          : dataPrefix.test(source) ? source : null;
        if (!imageUrl) throw new Error('ไม่พบ QR สำหรับ Authenticator');
        qr.src = imageUrl;
        qr.hidden = false;
        enroll.hidden = true;
        factor.replaceChildren(new Option(item.friendly_name || 'Authenticator ใหม่',item.id));
        form.hidden = false;
        state.textContent = 'สแกน QR ด้วยแอป Authenticator แล้วกรอกรหัส 6 หลักในหน้านี้';
      } catch (error) {
        if (version === run) state.textContent = error.message || message(error);
      } finally {
        enroll.disabled = false;
      }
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
