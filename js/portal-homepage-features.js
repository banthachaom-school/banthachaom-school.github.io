(function(global) {
  'use strict';

  var MAX_IMG_BYTES = 1024 * 1024;
  var ALLOWED_IMG_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  var STUDENT_CODE_RE = /^[0-9]{1,24}$/;
  var HEX64_RE = /^[a-f0-9]{64}$/;
  var lastFocused = null;
  var imgReadSeq = 0;
  var selectedImageFile = null;
  var selectedImagePreviewUrl = '';
  var SIGNED_URL_TTL_MS = 50000;
  var announcementsCache = [];
  var parentLinkToken = '';
  var parentSession = null;
  var isSubmittingAnnouncement = false;
  var newsImgObserver = null;
  var detailOpenSeq = 0;
  var feedLoadSeq = 0;
  var returnToAdminModal = false;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatThaiDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  }

  function isValidStudentCode(raw) {
    return STUDENT_CODE_RE.test(String(raw || '').trim());
  }

  function captureParentLinkToken() {
    try {
      var hash = global.location && global.location.hash ? global.location.hash.slice(1) : '';
      if (!hash) return '';
      var params = new URLSearchParams(hash);
      var raw = params.get('link') || params.get('parent-savings') || '';
      if (HEX64_RE.test(raw)) {
        parentLinkToken = raw;
        if (global.history && global.history.replaceState) {
          global.history.replaceState(null, '', global.location.pathname);
        }
        return parentLinkToken;
      }
    } catch (_) {}
    return '';
  }

  async function callSavingsParentApi(endpoint, payload) {
    var opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error'
    };
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
      opts.signal = AbortSignal.timeout(18000);
    }
    return fetch(endpoint, opts);
  }

  async function ensureParentSession(endpoint) {
    if (parentSession && Date.parse(parentSession.expires_at) > Date.now()) {
      return { ok: true, session: parentSession };
    }
    parentSession = null;
    if (!HEX64_RE.test(parentLinkToken)) {
      return { ok: false, status: 403, message: 'เพื่อความปลอดภัยของข้อมูลนักเรียน กรุณาเปิดผ่านลิงก์เฉพาะที่โรงเรียนมอบให้ หรือติดต่อครูประจำชั้นเพื่อรับลิงก์ใหม่ครับ' };
    }
    var res = await callSavingsParentApi(endpoint, { action: 'exchange', link_token: parentLinkToken });
    if (res.status === 429) {
      return { ok: false, status: 429, message: 'มีคำขอมากเกินไป กรุณารอสักครู่แล้วกดตรวจสอบอีกครั้ง' };
    }
    if (res.status === 403) {
      parentLinkToken = '';
      return { ok: false, status: 403, message: 'เปิดลิงก์ไม่ได้ กรุณาตรวจสอบลิงก์หรือติดต่อครูประจำชั้นเพื่อรับลิงก์ใหม่' };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, message: 'ระบบเช็กยอดไม่พร้อม กรุณาลองใหม่อีกครั้ง' };
    }
    var data = await res.json().catch(function() { return null; });
    if (!data || !HEX64_RE.test(data.session_token || '') || !data.expires_at) {
      return { ok: false, status: 502, message: 'ระบบเช็กยอดไม่พร้อม กรุณาลองใหม่' };
    }
    parentLinkToken = '';
    parentSession = { session_token: data.session_token, expires_at: data.expires_at };
    return { ok: true, session: parentSession };
  }

  function setPageInert(active) {
    var wrapper = global.document && global.document.getElementById('page-wrapper');
    if (wrapper && 'inert' in wrapper) wrapper.inert = Boolean(active);
  }

  function openModal(id) {
    var el = global.document.getElementById(id);
    if (!el) return;
    lastFocused = global.document.activeElement;
    el.classList.add('open');
    if (global.document.body && global.document.body.style) {
      global.document.body.style.overflow = 'hidden';
    }
    setPageInert(true);
    var focusTarget = el.querySelector && el.querySelector('input:not([type="hidden"]), textarea, button');
    if (focusTarget) focusTarget.focus();
  }

  function closeModal(id) {
    var el = global.document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    if (!global.document.querySelector('.hp-modal-backdrop.open')) {
      if (global.document.body && global.document.body.style) {
        global.document.body.style.overflow = '';
      }
      setPageInert(false);
    }
    if (id === 'hp-admin-news-modal' && returnToAdminModal) {
      returnToAdminModal = false;
      if (typeof global.openAdminModal === 'function') {
        global.openAdminModal();
        return;
      }
      var adminModal = global.document.getElementById('admin-modal');
      if (adminModal && adminModal.style) adminModal.style.display = 'flex';
    }
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
      lastFocused = null;
    }
  }

  function getConfig() {
    var root = global.document && global.document.documentElement ? global.document.documentElement.dataset : {};
    return {
      supabaseUrl: global.SUPABASE_URL || '',
      anonKey: global.SUPABASE_ANON_KEY || '',
      announcementsEnabled: root.portalAnnouncementsApi === 'enabled',
      parentSavingsEnabled: root.parentSavingsApi === 'enabled',
      parentSavingsEndpoint: root.parentSavingsEndpoint || ''
    };
  }

  function hasAnnouncementImage(item) {
    return !!(item && (item.has_image || item.image_path));
  }

  function isSignedUrlFresh(item) {
    if (!item || !item.signed_image_url || !item._signedAt) return false;
    var ttl = item._signedTtlMs || SIGNED_URL_TTL_MS;
    return (Date.now() - item._signedAt) < ttl;
  }

  function isAllowedSignedUrl(url, baseUrl) {
    if (typeof url !== 'string' || !url) return false;
    if (url.indexOf('https://') === 0) return true;
    var baseOrigin = String(baseUrl || '').replace(/\/+$/, '');
    return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(baseOrigin) &&
      url.indexOf(baseOrigin + '/') === 0;
  }

  async function fetchSignedImageUrl(item, cfg, forceRefresh) {
    if (!hasAnnouncementImage(item)) return '';
    if (item._imageUnavailable) return '';
    if (!forceRefresh && isSignedUrlFresh(item)) return item.signed_image_url;
    if (item._imagePromise) return item._imagePromise;
    if (!cfg || !cfg.supabaseUrl || !cfg.anonKey) return '';

    item._imagePromise = (async function() {
      try {
        var imgRes = await fetch(cfg.supabaseUrl + '/functions/v1/portal-announcement-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
          body: JSON.stringify({ id: item.id, mode: 'public' })
        });
        if (imgRes.status === 404 || imgRes.status === 403 || imgRes.status === 410) {
          item._imageUnavailable = true;
          item.signed_image_url = '';
          item._signedAt = 0;
          return '';
        }
        if (imgRes.ok) {
          var imgJson = await imgRes.json().catch(function() { return null; });
          if (imgJson && isAllowedSignedUrl(imgJson.url, cfg.supabaseUrl)) {
            item.signed_image_url = imgJson.url;
            item._signedAt = Date.now();
            item._signedTtlMs = (typeof imgJson.expires_in === 'number' && imgJson.expires_in > 10)
              ? (imgJson.expires_in - 10) * 1000
              : SIGNED_URL_TTL_MS;
            return item.signed_image_url;
          }
        }
      } catch (_) {}
      return '';
    })();

    try {
      return await item._imagePromise;
    } finally {
      item._imagePromise = null;
    }
  }

  function attachImageRetryHandler(imgEl, item) {
    if (!imgEl || !item || !imgEl.addEventListener) return;
    imgEl.addEventListener('error', async function() {
      if (item._imageUnavailable || (imgEl.dataset && imgEl.dataset.hpRetried === '1')) {
        if (imgEl.style) imgEl.style.display = 'none';
        return;
      }
      if (imgEl.dataset) imgEl.dataset.hpRetried = '1';
      var freshUrl = await fetchSignedImageUrl(item, getConfig(), true);
      if (freshUrl && imgEl.src !== freshUrl) {
        imgEl.src = freshUrl;
      } else if (imgEl.style) {
        imgEl.style.display = 'none';
      }
    });
  }

  function renderNewsDetailBody(bodyEl, item, imgUrl) {
    if (!bodyEl || !item) return;
    bodyEl.innerHTML =
      (imgUrl ? '<img id="hp-news-detail-img" src="' + esc(imgUrl) + '" alt="' + esc(item.image_alt || '') + '" style="width:100%;border-radius:14px;margin-bottom:12px;">' : '') +
      '<p style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">เผยแพร่เมื่อ ' + esc(formatThaiDate(item.published_at || item.updated_at)) + '</p>' +
      '<p style="white-space:pre-wrap;line-height:1.7;">' + esc(item.body) + '</p>';
    var detailImg = bodyEl.querySelector ? bodyEl.querySelector('#hp-news-detail-img') : null;
    if (detailImg) attachImageRetryHandler(detailImg, item);
  }

  function renderNewsGrid(items) {
    var grid = global.document.getElementById('portal-news-grid');
    if (!grid) return;
    if (newsImgObserver && newsImgObserver.disconnect) { newsImgObserver.disconnect(); }
    newsImgObserver = null;
    announcementsCache = Array.isArray(items) ? items : [];
    if (!announcementsCache.length) {
      grid.innerHTML = '<div class="hp-empty-box">ยังไม่มีประกาศประชาสัมพันธ์ในขณะนี้</div>';
      return;
    }
    grid.innerHTML = announcementsCache.map(function(a) {
      var dateStr = formatThaiDate(a.published_at || a.updated_at);
      var cover = hasAnnouncementImage(a)
        ? '<img class="hp-news-cover" data-hp-img-id="' + esc(a.id) + '"' +
          (a.signed_image_url ? ' src="' + esc(a.signed_image_url) + '"' : '') +
          ' alt="' + esc(a.image_alt || '') + '" loading="lazy">'
        : '<div class="hp-news-cover" aria-hidden="true">📣</div>';
      return '<button type="button" class="hp-news-card lg-glass lg-interactive" data-hp-news-id="' + esc(a.id) + '">' +
        cover +
        '<div class="hp-news-body">' +
          '<div class="hp-news-meta">' +
            (a.pinned ? '<span class="hp-pin-tag">ปักหมุด</span>' : '') +
            '<span>' + esc(dateStr) + '</span>' +
          '</div>' +
          '<div class="hp-news-title">' + esc(a.title) + '</div>' +
          '<div class="hp-news-excerpt">' + esc(a.body) + '</div>' +
        '</div>' +
      '</button>';
    }).join('');

    var cardImgs = grid.querySelectorAll('img[data-hp-img-id]');
    if (cardImgs && cardImgs.length) {
      cardImgs.forEach(function(imgEl) {
        var item = announcementsCache.find(function(x) { return String(x.id) === imgEl.dataset.hpImgId; });
        if (item) attachImageRetryHandler(imgEl, item);
      });
      if (typeof global.IntersectionObserver === 'function') {
        newsImgObserver = new global.IntersectionObserver(function(entries) {
          entries.forEach(function(entry) {
            if (!entry.isIntersecting) return;
            var target = entry.target;
            if (newsImgObserver && newsImgObserver.unobserve) newsImgObserver.unobserve(target);
            var item = announcementsCache.find(function(x) { return String(x.id) === (target.dataset && target.dataset.hpImgId); });
            if (!item || item._imageUnavailable) return;
            fetchSignedImageUrl(item, getConfig(), false).then(function(url) {
              if (url) { target.src = url; }
              else if (target.style) { target.style.display = 'none'; }
            });
          });
        }, { rootMargin: '120px 0px' });
        cardImgs.forEach(function(imgEl) {
          var item = announcementsCache.find(function(x) { return String(x.id) === imgEl.dataset.hpImgId; });
          if (item && !isSignedUrlFresh(item) && !item._imageUnavailable) {
            newsImgObserver.observe(imgEl);
          }
        });
      }
    }

    grid.querySelectorAll('[data-hp-news-id]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var item = announcementsCache.find(function(x) { return String(x.id) === btn.dataset.hpNewsId; });
        if (!item) return;
        var openSeq = ++detailOpenSeq;
        var titleEl = global.document.getElementById('hp-news-detail-title');
        var bodyEl = global.document.getElementById('hp-news-detail-content');
        if (titleEl) titleEl.textContent = item.title || 'รายละเอียดประกาศ';
        var freshNow = isSignedUrlFresh(item) ? item.signed_image_url : '';
        renderNewsDetailBody(bodyEl, item, freshNow);
        openModal('hp-news-detail-modal');
        if (hasAnnouncementImage(item) && !freshNow && !item._imageUnavailable) {
          fetchSignedImageUrl(item, getConfig(), true).then(function(freshUrl) {
            if (openSeq !== detailOpenSeq) return;
            renderNewsDetailBody(bodyEl, item, freshUrl);
          });
        }
      });
    });
  }

  function renderNewsLoading() {
    var grid = global.document.getElementById('portal-news-grid');
    if (!grid) return;
    grid.innerHTML = '<div class="hp-empty-box" role="status">กำลังโหลดประกาศประชาสัมพันธ์…</div>';
  }

  function renderNewsError() {
    var grid = global.document.getElementById('portal-news-grid');
    if (!grid) return;
    if (newsImgObserver && newsImgObserver.disconnect) { newsImgObserver.disconnect(); }
    newsImgObserver = null;
    announcementsCache = [];
    grid.innerHTML = '<div class="hp-empty-box hp-error-box" role="alert">' +
      '<span>โหลดประกาศประชาสัมพันธ์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่</span>' +
      '<button type="button" class="hp-retry-btn" data-hp-news-retry>ลองโหลดใหม่</button>' +
    '</div>';
    var retryBtn = grid.querySelector && grid.querySelector('[data-hp-news-retry]');
    if (retryBtn && retryBtn.addEventListener) {
      retryBtn.addEventListener('click', function() { loadPublicAnnouncements(); });
    }
  }

  async function loadPublicAnnouncements() {
    var seq = ++feedLoadSeq;
    var cfg = getConfig();
    if (!cfg.announcementsEnabled || !cfg.supabaseUrl || !cfg.anonKey) {
      renderNewsGrid([]);
      return;
    }
    renderNewsLoading();
    try {
      var res = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/portal_announcement_feed', {
        method: 'POST',
        headers: {
          apikey: cfg.anonKey,
          Authorization: 'Bearer ' + cfg.anonKey,
          'Content-Type': 'application/json',
          'Content-Profile': 'api'
        },
        body: JSON.stringify({ p_limit: 9 })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var rows = await res.json();
      if (seq !== feedLoadSeq) return;
      if (!Array.isArray(rows)) { renderNewsGrid([]); return; }
      if (typeof global.IntersectionObserver !== 'function') {
        await Promise.all(rows.map(function(item) { return fetchSignedImageUrl(item, cfg, false); }));
      }
      if (seq !== feedLoadSeq) return;
      renderNewsGrid(rows);
    } catch (_) {
      if (seq !== feedLoadSeq) return;
      renderNewsError();
    }
  }

  async function handleParentSavingsSubmit(e) {
    e.preventDefault();
    var input = global.document.getElementById('hp-student-code');
    var out = global.document.getElementById('hp-savings-result');
    var btn = e.target && e.target.querySelector('button[type="submit"]');
    if (!input || !out) return;
    if (btn && btn.disabled) return;

    var code = String(input.value || '').trim();
    if (!isValidStudentCode(code)) {
      out.innerHTML = '<div class="hp-hint-box">กรุณากรอกเลขประจำตัวนักเรียนเป็นตัวเลข 1–24 หลัก (รองรับเลขศูนย์นำหน้า เช่น 00142)</div>';
      input.focus();
      return;
    }
    var cfg = getConfig();
    var endpoint = cfg.parentSavingsEndpoint || '/api/savings-parent';
    if (!cfg.parentSavingsEnabled) {
      out.innerHTML = '<div class="hp-hint-box">ช่องทางเช็กยอดออมทรัพย์ผู้ปกครองผ่านลิงก์เฉพาะกำลังเตรียมเปิดใช้งาน กรุณาติดต่อครูประจำชั้นเพื่อรับลิงก์เมื่อโรงเรียนประกาศเปิดบริการครับ</div>';
      return;
    }

    if (btn) btn.disabled = true;
    out.innerHTML = '<div class="hp-hint-box">กำลังตรวจสอบยอดออมทรัพย์...</div>';
    try {
      var ex = await ensureParentSession(endpoint);
      if (!ex.ok) {
        out.innerHTML = '<div class="hp-hint-box">' + esc(ex.message) + '</div>';
        return;
      }
      if (Date.parse(ex.session.expires_at) <= Date.now()) {
        parentSession = null;
        out.innerHTML = '<div class="hp-hint-box">เซสชันหมดเวลา กรุณาเปิดลิงก์จากโรงเรียนอีกครั้ง</div>';
        return;
      }
      var res = await callSavingsParentApi(endpoint, {
        action: 'lookup',
        session_token: ex.session.session_token,
        student_number: code
      });
      if (res.status === 429) {
        out.innerHTML = '<div class="hp-hint-box">มีคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่</div>';
        return;
      }
      if (res.status === 403) {
        out.innerHTML = '<div class="hp-hint-box">เช็กยอดไม่ได้ กรุณาตรวจเลขประจำตัวนักเรียน (รวมเลขศูนย์นำหน้า) หรือเปิดลิงก์ใหม่</div>';
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var result = await res.json().catch(function() { return null; });
      if (!result || !Number.isFinite(result.balance)) throw new Error('invalid_balance');
      var formatted = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 }).format(result.balance);
      out.innerHTML =
        '<div class="hp-savings-hero">' +
          '<div style="font-size:13.5px;color:var(--ink-secondary);">ยอดเงินออมคงเหลือ (รหัส ' + esc(code) + ')</div>' +
          '<div class="hp-savings-amount">' + esc(formatted) + ' บาท</div>' +
          '<div style="font-size:12.5px;color:var(--ink-muted);">แสดงเฉพาะยอดคงเหลือเพื่อคุ้มครองข้อมูลส่วนบุคคลของนักเรียน</div>' +
        '</div>';
    } catch (_) {
      out.innerHTML = '<div class="hp-hint-box">ระบบเช็กยอดไม่พร้อม กรุณาลองใหม่</div>';
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function updateAdminPreview() {
    var box = global.document.getElementById('hp-admin-live-preview');
    if (!box) return;
    var titleEl = global.document.getElementById('hp-an-title');
    var bodyEl = global.document.getElementById('hp-an-body');
    var pinEl = global.document.getElementById('hp-an-pin');
    var title = (titleEl && titleEl.value.trim()) || 'หัวข้อประกาศตัวอย่าง';
    var body = (bodyEl && bodyEl.value.trim()) || 'ข้อความรายละเอียดประกาศจะแสดงตรงนี้แบบสด...';
    var pinned = !!(pinEl && pinEl.checked);
    box.innerHTML =
      '<div class="hp-news-card lg-glass" style="pointer-events:none;">' +
        (selectedImagePreviewUrl ? '<img class="hp-news-cover" src="' + esc(selectedImagePreviewUrl) + '" alt="">' : '<div class="hp-news-cover" aria-hidden="true">📣</div>') +
        '<div class="hp-news-body">' +
          '<div class="hp-news-meta">' + (pinned ? '<span class="hp-pin-tag">ปักหมุด</span>' : '') + '<span>' + esc(formatThaiDate(new Date().toISOString())) + '</span></div>' +
          '<div class="hp-news-title">' + esc(title) + '</div>' +
          '<div class="hp-news-excerpt">' + esc(body) + '</div>' +
        '</div>' +
      '</div>';
  }

  function handleAdminImageChange(e) {
    var seq = ++imgReadSeq;
    var file = e.target.files && e.target.files[0];
    if (!file) {
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      updateAdminPreview();
      return;
    }
    if (!ALLOWED_IMG_TYPES[file.type] || file.size > MAX_IMG_BYTES) {
      e.target.value = '';
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      updateAdminPreview();
      alert('รองรับเฉพาะไฟล์ JPEG หรือ WebP ขนาดไม่เกิน 1 MB ครับ');
      return;
    }
    selectedImageFile = file;
    var reader = new FileReader();
    reader.onload = function(ev) {
      if (seq !== imgReadSeq) return;
      selectedImagePreviewUrl = String(ev.target.result || '');
      updateAdminPreview();
    };
    reader.onerror = function() {
      if (seq !== imgReadSeq) return;
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      updateAdminPreview();
      alert('ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองใหม่อีกครั้ง');
    };
    reader.readAsDataURL(file);
  }

  async function submitAdminAnnouncement(publishNow) {
    var form = global.document.getElementById('hp-admin-news-form');
    var titleEl = global.document.getElementById('hp-an-title');
    var bodyEl = global.document.getElementById('hp-an-body');
    var pinEl = global.document.getElementById('hp-an-pin');
    var msgEl = global.document.getElementById('hp-admin-news-msg');
    if (!form || !titleEl || !bodyEl) return;

    var title = titleEl.value.trim();
    var body = bodyEl.value.trim();
    if (!title) { titleEl.value = ''; form.reportValidity(); titleEl.focus(); return; }
    if (!body) { bodyEl.value = ''; form.reportValidity(); bodyEl.focus(); return; }

    var cfg = getConfig();
    if (!cfg.announcementsEnabled || !global.PortalAdminAuth) {
      if (msgEl) msgEl.textContent = 'ระบบจัดการประกาศยังไม่เปิดใช้งานบนสภาพแวดล้อมนี้';
      return;
    }
    if (isSubmittingAnnouncement) return;
    isSubmittingAnnouncement = true;
    var submitBtn = form.querySelector ? form.querySelector('button[type="submit"]') : null;
    var draftBtnEl = global.document.getElementById('hp-btn-save-draft');
    if (submitBtn) submitBtn.disabled = true;
    if (draftBtnEl) draftBtnEl.disabled = true;
    if (msgEl) msgEl.textContent = 'กำลังบันทึกประกาศ...';
    var saved = null;
    try {
      var id = (global.crypto && global.crypto.randomUUID) ? global.crypto.randomUUID() : null;
      if (!id) throw new Error('เบราว์เซอร์ไม่รองรับ randomUUID');
      var pData = { title: title, body: body, pinned: !!(pinEl && pinEl.checked) };
      if (selectedImageFile) {
        var ext = ALLOWED_IMG_TYPES[selectedImageFile.type];
        var session = global.SchoolAuth && global.SchoolAuth.getSession ? await global.SchoolAuth.getSession() : null;
        var jwt = session && session.access_token ? session.access_token : '';
        if (!jwt) throw new Error('กรุณาเข้าสู่ระบบและยืนยันตัวตนสองขั้นในแผงผู้ดูแลก่อนอัปโหลดรูปภาพ');
        var prepRes = await fetch(cfg.supabaseUrl + '/functions/v1/portal-announcement-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + jwt },
          body: JSON.stringify({ id: id, mode: 'upload', ext: ext })
        });
        var prep = await prepRes.json().catch(function() { return null; });
        var uploadedPath = prep && (prep.path || prep.image_path);
        if (!prepRes.ok || !prep || !prep.upload_url || !uploadedPath) {
          throw new Error('เตรียมพื้นที่อัปโหลดรูปภาพไม่สำเร็จ');
        }
        var putRes = await fetch(prep.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': selectedImageFile.type },
          body: selectedImageFile
        });
        if (!putRes.ok) throw new Error('อัปโหลดรูปภาพขึ้นระบบไม่สำเร็จ');
        pData.image_path = uploadedPath;
        pData.image_alt = title.slice(0, 200);
      }
      saved = await global.PortalAdminAuth.rpc('portal_announcement_manage', {
        p_action: 'save',
        p_id: id,
        p_version: null,
        p_data: pData
      });
      if (publishNow && saved && saved.updated_at) {
        await global.PortalAdminAuth.rpc('portal_announcement_manage', {
          p_action: 'publish',
          p_id: id,
          p_version: saved.updated_at,
          p_data: null
        });
      }
      imgReadSeq++;
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      form.reset();
      updateAdminPreview();
      if (msgEl) msgEl.textContent = publishNow ? '✅ เผยแพร่ประกาศเรียบร้อยแล้ว' : '✅ บันทึกแบบร่างเรียบร้อยแล้ว';
      loadPublicAnnouncements();
      loadAdminAnnouncements();
    } catch (err) {
      if (saved) loadAdminAnnouncements();
      if (msgEl) msgEl.textContent = '❌ ' + (global.PortalAdminAuth && global.PortalAdminAuth.message ? global.PortalAdminAuth.message(err) : (err && err.message) || 'บันทึกไม่สำเร็จ');
    } finally {
      isSubmittingAnnouncement = false;
      if (submitBtn) submitBtn.disabled = false;
      if (draftBtnEl) draftBtnEl.disabled = false;
    }
  }

  async function loadAdminAnnouncements() {
    var listEl = global.document.getElementById('hp-admin-news-list');
    if (!listEl) return;
    var cfg = getConfig();
    if (!cfg.announcementsEnabled || !global.PortalAdminAuth) {
      listEl.innerHTML = '<div style="font-size:12.5px;color:var(--ink-muted);">ระบบจัดการประกาศยังไม่เปิดใช้งานในสภาพแวดล้อมนี้</div>';
      return;
    }
    listEl.innerHTML = '<div style="font-size:12.5px;color:var(--ink-muted);">กำลังโหลดรายการประกาศ...</div>';
    try {
      var rows = await global.PortalAdminAuth.rpc('portal_announcement_manage', {
        p_action: 'list',
        p_id: null,
        p_version: null,
        p_data: null
      });
      var items = Array.isArray(rows) ? rows : [];
      if (!items.length) {
        listEl.innerHTML = '<div style="font-size:12.5px;color:var(--ink-muted);">ยังไม่มีประกาศในระบบ</div>';
        return;
      }
      var statusLabels = { published: 'เผยแพร่แล้ว', draft: 'แบบร่าง', withdrawn: 'ถอนแล้ว' };
      listEl.innerHTML = '<div style="font-size:13px;font-weight:700;margin-bottom:8px;">รายการประกาศทั้งหมด (' + items.length + ')</div>' +
        items.map(function(item) {
          var isPub = item.status === 'published';
          var toggleAction = isPub ? 'withdraw' : 'publish';
          var toggleLabel = isPub ? 'ถอนประกาศ' : 'เผยแพร่';
          return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--hairline);border-radius:10px;margin-bottom:6px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(item.title) + '</div>' +
              '<div style="font-size:11.5px;color:var(--ink-muted);">' + esc(statusLabels[item.status] || item.status) + (item.pinned ? ' · ปักหมุด' : '') + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-shrink:0;">' +
              '<button type="button" class="auth-secondary" data-hp-an-act="' + toggleAction + '" data-hp-an-id="' + esc(item.id) + '" data-hp-an-ver="' + esc(item.updated_at || '') + '" style="min-height:44px;padding:8px 12px;font-size:13px;">' + toggleLabel + '</button>' +
              '<button type="button" class="auth-secondary" data-hp-an-act="delete" data-hp-an-id="' + esc(item.id) + '" data-hp-an-ver="' + esc(item.updated_at || '') + '" style="min-height:44px;padding:8px 12px;font-size:13px;color:var(--danger-text);">ลบ</button>' +
            '</div>' +
          '</div>';
        }).join('');
      listEl.querySelectorAll('[data-hp-an-act]').forEach(function(btn) {
        btn.addEventListener('click', async function() {
          var act = btn.dataset.hpAnAct;
          var msgEl = global.document.getElementById('hp-admin-news-msg');
          if (act === 'delete' && btn.dataset.confirmDelete !== '1') {
            btn.dataset.confirmDelete = '1';
            btn.textContent = 'กดซ้ำเพื่อลบ';
            if (msgEl) msgEl.textContent = 'กดปุ่ม "กดซ้ำเพื่อลบ" อีกครั้งภายใน 4 วินาทีเพื่อยืนยันการลบถาวร';
            if (btn._confirmTimer) clearTimeout(btn._confirmTimer);
            btn._confirmTimer = setTimeout(function() {
              btn.dataset.confirmDelete = '';
              btn.textContent = 'ลบ';
            }, 4000);
            return;
          }
          if (btn._confirmTimer) { clearTimeout(btn._confirmTimer); btn._confirmTimer = null; }
          btn.disabled = true;
          try {
            await global.PortalAdminAuth.rpc('portal_announcement_manage', {
              p_action: act,
              p_id: btn.dataset.hpAnId,
              p_version: btn.dataset.hpAnVer,
              p_data: null
            });
            if (msgEl) msgEl.textContent = act === 'withdraw' ? '✅ ถอนประกาศแล้ว' : (act === 'delete' ? '✅ ลบประกาศแล้ว' : '✅ เผยแพร่ประกาศแล้ว');
            loadPublicAnnouncements();
            loadAdminAnnouncements();
          } catch (err) {
            btn.disabled = false;
            if (msgEl) msgEl.textContent = '❌ ' + (global.PortalAdminAuth.message ? global.PortalAdminAuth.message(err) : (err && err.message) || 'ดำเนินการไม่สำเร็จ');
          }
        });
      });
    } catch (err) {
      listEl.innerHTML = '<div style="font-size:12.5px;color:var(--danger-text);">โหลดรายการประกาศไม่สำเร็จ: ' + esc((global.PortalAdminAuth && global.PortalAdminAuth.message ? global.PortalAdminAuth.message(err) : err && err.message) || '') + '</div>';
    }
  }

  function init() {
    if (!global.document) return;
    captureParentLinkToken();

    var openSavingsBtn = global.document.getElementById('hp-open-savings-btn');
    if (openSavingsBtn) openSavingsBtn.addEventListener('click', function() { openModal('hp-savings-modal'); });

    var savingsForm = global.document.getElementById('hp-savings-form');
    if (savingsForm) savingsForm.addEventListener('submit', handleParentSavingsSubmit);

    var openAdminNewsBtn = global.document.getElementById('open-admin-news-btn');
    if (openAdminNewsBtn) {
      openAdminNewsBtn.addEventListener('click', function() {
        var adminModal = global.document.getElementById('admin-modal');
        returnToAdminModal = Boolean(adminModal && adminModal.style && adminModal.style.display === 'flex');
        if (adminModal) adminModal.style.display = 'none';
        updateAdminPreview();
        openModal('hp-admin-news-modal');
        loadAdminAnnouncements();
      });
    }

    ['hp-an-title', 'hp-an-body'].forEach(function(id) {
      var el = global.document.getElementById(id);
      if (el) el.addEventListener('input', updateAdminPreview);
    });
    var pinEl = global.document.getElementById('hp-an-pin');
    if (pinEl) pinEl.addEventListener('change', updateAdminPreview);
    var imgEl = global.document.getElementById('hp-an-img');
    if (imgEl) imgEl.addEventListener('change', handleAdminImageChange);

    var adminForm = global.document.getElementById('hp-admin-news-form');
    if (adminForm) adminForm.addEventListener('submit', function(e) { e.preventDefault(); submitAdminAnnouncement(true); });
    var draftBtn = global.document.getElementById('hp-btn-save-draft');
    if (draftBtn) draftBtn.addEventListener('click', function() { submitAdminAnnouncement(false); });

    global.document.querySelectorAll('[data-hp-close]').forEach(function(b) {
      b.addEventListener('click', function() { closeModal(b.dataset.hpClose); });
    });
    global.document.querySelectorAll('.hp-modal-backdrop').forEach(function(m) {
      m.addEventListener('click', function(e) { if (e.target === m) closeModal(m.id); });
    });
    global.document.addEventListener('keydown', function(e) {
      var openModals = global.document.querySelectorAll('.hp-modal-backdrop.open');
      if (!openModals || !openModals.length) return;
      var activeModal = openModals[openModals.length - 1];
      if (e.key === 'Escape') {
        closeModal(activeModal.id);
        return;
      }
      if (e.key === 'Tab' && activeModal.querySelectorAll) {
        var focusables = Array.from(activeModal.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter(function(node) { return !node.hidden && node.offsetParent !== null; });
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && global.document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && global.document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    loadPublicAnnouncements();
    if (parentLinkToken) openModal('hp-savings-modal');
  }

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  global.PortalHomepageFeatures = Object.freeze({
    isValidStudentCode: isValidStudentCode,
    formatThaiDate: formatThaiDate,
    esc: esc,
    isHex64: function(v) { return HEX64_RE.test(String(v || '')); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
