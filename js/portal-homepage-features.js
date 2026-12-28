(function(global) {
  'use strict';

  var MAX_IMG_BYTES = 1024 * 1024;
  var TARGET_COMPRESSED_BYTES = 920 * 1024;
  var ALLOWED_IMG_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  var INPUT_IMG_TYPES = { 'image/jpeg': true, 'image/webp': true, 'image/png': true };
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
  var editingAnnouncement = null;
  var removeExistingImage = false;
  var adminItemsCache = [];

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
    if (!global.document || !global.document.getElementById) return;
    ['site-header', 'page-wrapper', 'site-footer'].forEach(function(id) {
      var node = global.document.getElementById(id);
      if (node && 'inert' in node) node.inert = Boolean(active);
    });
  }

  function hasOtherOpenDialog() {
    var doc = global.document;
    if (!doc) return false;
    if (doc.querySelector && doc.querySelector('.hp-modal-backdrop.open')) return true;
    var adminModal = doc.getElementById && doc.getElementById('admin-modal');
    if (adminModal && adminModal.style && adminModal.style.display === 'flex') return true;
    var errModal = doc.getElementById && doc.getElementById('error-modal');
    if (errModal && errModal.classList && errModal.classList.contains('show')) return true;
    var sysOverlay = doc.getElementById && doc.getElementById('system-overlay');
    if (sysOverlay && sysOverlay.classList && sysOverlay.classList.contains('active')) return true;
    return false;
  }

  function openSavingsModal() {
    var out = global.document && global.document.getElementById('hp-savings-result');
    var cfg = getConfig();
    if (out && !cfg.parentSavingsEnabled) {
      out.innerHTML = '<div class="hp-hint-box">ระบบตรวจยอดออมทรัพย์ด้วยเลขประจำตัวนักเรียนกำลังเตรียมเปิดใช้งาน หลังโรงเรียนยืนยันทะเบียนเลขประจำตัวแล้ว จะใช้เลขประจำตัวตรวจจากหน้านี้ได้โดยตรง (ระหว่างนี้ติดต่อสอบถามครูประจำชั้นได้ครับ)</div>';
    } else if (out) {
      out.innerHTML = '';
    }
    openModal('hp-savings-modal');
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
    var focusTarget = el.querySelector && (
      el.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled])') ||
      el.querySelector('button:not([disabled])')
    );
    if (focusTarget) focusTarget.focus();
  }

  function closeModal(id) {
    var el = global.document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    if (id === 'hp-admin-news-modal' && returnToAdminModal) {
      returnToAdminModal = false;
      lastFocused = null;
      if (typeof global.openAdminModal === 'function') {
        global.openAdminModal(true);
        return;
      }
      var adminModal = global.document.getElementById('admin-modal');
      if (adminModal && adminModal.style) adminModal.style.display = 'flex';
    }
    if (!hasOtherOpenDialog()) {
      if (global.document.body && global.document.body.style) {
        global.document.body.style.overflow = '';
      }
      setPageInert(false);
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

  function linkifySafe(text) {
    var escaped = esc(text);
    return escaped.replace(/(https?:\/\/[^\s<>"'&]+(?:&amp;[^\s<>"'&]+)*)/g, function(match) {
      var trail = '';
      var clean = match;
      while (/[.,)!?\]。]$/.test(clean)) {
        trail = clean.slice(-1) + trail;
        clean = clean.slice(0, -1);
      }
      if (!/^https?:\/\//i.test(clean)) return match;
      return '<a class="hp-body-link" href="' + clean + '" target="_blank" rel="noopener noreferrer">' + clean + '</a>' + trail;
    });
  }

  function renderNewsDetailBody(bodyEl, item, imgUrl) {
    if (!bodyEl || !item) return;
    bodyEl.innerHTML =
      (imgUrl ? '<a href="' + esc(imgUrl) + '" target="_blank" rel="noopener noreferrer" title="คลิกเพื่อดูภาพขนาดเต็ม"><img id="hp-news-detail-img" src="' + esc(imgUrl) + '" alt="' + esc(item.image_alt || '') + '" style="width:100%;border-radius:14px;margin-bottom:12px;cursor:zoom-in;"></a>' : '') +
      '<p style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">' +
        (item.pinned ? '<span class="hp-pin-tag" style="margin-right:6px;">ปักหมุด</span>' : '') +
        'เผยแพร่เมื่อ ' + esc(formatThaiDate(item.published_at || item.updated_at)) +
      '</p>' +
      '<p style="white-space:pre-wrap;line-height:1.75;word-break:break-word;">' + linkifySafe(item.body) + '</p>' +
      '<div class="hp-detail-actions">' +
        '<button type="button" class="hp-row-btn auth-secondary" id="hp-news-copy-btn">📋 คัดลอกข้อความส่งต่อ LINE</button>' +
        '<span id="hp-news-copy-status" role="status" aria-live="polite" style="font-size:12.5px;color:var(--ink-muted);"></span>' +
      '</div>';
    var detailImg = bodyEl.querySelector ? bodyEl.querySelector('#hp-news-detail-img') : null;
    if (detailImg) attachImageRetryHandler(detailImg, item);
    var copyBtn = bodyEl.querySelector ? bodyEl.querySelector('#hp-news-copy-btn') : null;
    var copyStatus = bodyEl.querySelector ? bodyEl.querySelector('#hp-news-copy-status') : null;
    if (copyBtn && copyBtn.addEventListener) {
      copyBtn.addEventListener('click', function() {
        var shareText = '📣 ' + String(item.title || '') + '\n\n' + String(item.body || '') +
          '\n\n— โรงเรียนบ้านท่าชะอม' + (global.location && global.location.href ? '\n' + global.location.href.split('#')[0] : '');
        if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
          global.navigator.clipboard.writeText(shareText).then(function() {
            if (copyStatus) copyStatus.textContent = '✅ คัดลอกข้อความแล้ว';
          }).catch(function() {
            if (copyStatus) copyStatus.textContent = 'คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกข้อความเพื่อคัดลอก';
          });
        } else if (copyStatus) {
          copyStatus.textContent = 'เบราว์เซอร์ไม่รองรับการคัดลอกอัตโนมัติ';
        }
      });
    }
  }

  function renderNewsGrid(items) {
    var grid = global.document.getElementById('portal-news-grid');
    if (!grid) return;
    if (newsImgObserver && newsImgObserver.disconnect) { newsImgObserver.disconnect(); }
    newsImgObserver = null;
    announcementsCache = Array.isArray(items) ? items : [];
    if (!announcementsCache.length) {
      grid.innerHTML = '<div class="hp-empty-box hp-empty-friendly"><span class="hp-empty-icon" aria-hidden="true">🌿</span><div><strong>ยังไม่มีประกาศใหม่ในขณะนี้</strong><div style="font-size:12.5px;margin-top:2px;">ข่าวสาร กิจกรรม และประกาศสำคัญจากโรงเรียนจะแสดงที่กระดานนี้โดยอัตโนมัติ</div></div></div>';
      return;
    }
    grid.innerHTML = announcementsCache.map(function(a) {
      var dateStr = formatThaiDate(a.published_at || a.updated_at);
      var cover = hasAnnouncementImage(a)
        ? '<img class="hp-news-cover" data-hp-img-id="' + esc(a.id) + '"' +
          (a.signed_image_url ? ' src="' + esc(a.signed_image_url) + '"' : '') +
          ' alt="' + esc(a.image_alt || '') + '" loading="lazy">'
        : '<div class="hp-news-cover" aria-hidden="true">📣</div>';
      return '<button type="button" class="hp-news-card lg-glass lg-interactive' + (a.pinned ? ' hp-news-pinned' : '') + '" data-hp-news-id="' + esc(a.id) + '">' +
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

  var SAVED_CODE_KEY = 'btc_parent_saved_code_v1';

  function loadRememberedCode() {
    var input = global.document.getElementById('hp-student-code');
    var chk = global.document.getElementById('hp-remember-code');
    if (!input || !chk) return;
    try {
      var saved = localStorage.getItem(SAVED_CODE_KEY) || '';
      if (saved && isValidStudentCode(saved)) {
        input.value = saved;
        chk.checked = true;
      }
    } catch (_) {}
    chk.addEventListener('change', function() {
      if (!chk.checked) {
        try { localStorage.removeItem(SAVED_CODE_KEY); } catch (_) {}
      }
    });
  }

  async function handleParentSavingsSubmit(e) {
    e.preventDefault();
    var input = global.document.getElementById('hp-student-code');
    var chk = global.document.getElementById('hp-remember-code');
    var out = global.document.getElementById('hp-savings-result');
    var btn = e.target && e.target.querySelector('button[type="submit"]');
    if (!input || !out) return;
    if (btn && btn.disabled) return;

    var code = String(input.value || '').replace(/[\s\-]+/g, '').trim();
    input.value = code;
    if (!isValidStudentCode(code)) {
      out.innerHTML = '<div class="hp-hint-box">กรุณากรอกเลขประจำตัวนักเรียนเป็นตัวเลข 1–24 หลัก (รองรับเลขศูนย์นำหน้า เช่น 00142)</div>';
      input.focus();
      return;
    }
    try {
      if (chk && chk.checked) localStorage.setItem(SAVED_CODE_KEY, code);
      else localStorage.removeItem(SAVED_CODE_KEY);
    } catch (_) {}
    var cfg = getConfig();
    var endpoint = cfg.parentSavingsEndpoint || '/api/savings-parent';
    if (!cfg.parentSavingsEnabled) {
      out.innerHTML = '<div class="hp-hint-box">ช่องทางเช็กยอดออมทรัพย์ผู้ปกครองผ่านลิงก์เฉพาะกำลังเตรียมเปิดใช้งาน กรุณาติดต่อครูประจำชั้นเพื่อรับลิงก์เมื่อโรงเรียนประกาศเปิดบริการครับ</div>';
      return;
    }

    if (btn) btn.disabled = true;
    out.innerHTML = '<div class="hp-hint-box">กำลังตรวจสอบยอดออมทรัพย์...</div>';
    try {
      var res;
      // หากเปิดผ่านลิงก์เฉพาะ (?link=<64-hex>) หรือมี session เดิม ให้ใช้ช่องทาง session ตามปกติ
      // หากเข้าหน้าหลักเว็บโรงเรียนโดยตรง ให้ใช้ public_lookup ด้วยเลขประจำตัวนักเรียน (แสดงเฉพาะยอดคงเหลือ)
      if (HEX64_RE.test(parentLinkToken) || (parentSession && Date.parse(parentSession.expires_at) > Date.now())) {
        var ex = await ensureParentSession(endpoint);
        if (!ex.ok) {
          out.innerHTML = '<div class="hp-hint-box">' + esc(ex.message) + '</div>';
          return;
        }
        if (Date.parse(ex.session.expires_at) <= Date.now()) {
          parentSession = null;
          out.innerHTML = '<div class="hp-hint-box">เซสชันหมดเวลา กรุณากดตรวจสอบอีกครั้ง</div>';
          return;
        }
        res = await callSavingsParentApi(endpoint, {
          action: 'lookup',
          session_token: ex.session.session_token,
          student_number: code
        });
      } else {
        res = await callSavingsParentApi(endpoint, {
          action: 'public_lookup',
          student_number: code
        });
      }
      if (res.status === 429) {
        out.innerHTML = '<div class="hp-hint-box">มีคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่</div>';
        return;
      }
      if (res.status === 403) {
        out.innerHTML = '<div class="hp-hint-box">ไม่พบเลขประจำตัวนักเรียนนี้ในระบบออมทรัพย์ กรุณาตรวจเลขประจำตัว (เช่น 00142) หรือติดต่อครูประจำชั้น</div>';
        return;
      }
      if (res.status === 502) {
        out.innerHTML = '<div class="hp-hint-box">ระบบเช็กยอดด้วยเลขประจำตัวยังไม่พร้อมเชื่อมต่อฐานข้อมูล (รหัส 502) กรุณาให้ผู้ดูแลระบบติดตั้งฟังก์ชัน <code>savings_parent_public_resolve</code> ใน Supabase หรือติดต่อครูประจำชั้นครับ</div>';
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var result = await res.json().catch(function() { return null; });
      if (!result || !Number.isFinite(result.balance)) throw new Error('invalid_balance');
      var formatted = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 }).format(result.balance);
      var checkedAt = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      var copyMsg = 'ยอดออมทรัพย์นักเรียน (รหัส ' + code + '): ' + formatted + ' บาท (ตรวจเมื่อ ' + checkedAt + ' น.)';
      out.innerHTML =
        '<div class="hp-savings-hero">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            '<img src="assets/mascot/chaom-savings.webp" alt="" width="56" height="56" style="width:56px;height:56px;object-fit:contain;flex-shrink:0;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:13.5px;color:var(--ink-secondary);">ยอดเงินออมคงเหลือ (รหัส ' + esc(code) + ')</div>' +
              '<div class="hp-savings-amount" id="hp-savings-amount-val">' + esc(formatted) + ' บาท</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
            '<span style="font-size:12.5px;color:var(--ink-muted);">ตรวจเมื่อ ' + esc(checkedAt) + ' น. · แสดงเฉพาะยอดคงเหลือ</span>' +
            '<button type="button" class="hp-retry-btn" id="hp-copy-savings-btn" style="padding:4px 10px;font-size:12.5px;">📋 คัดลอกยอด</button>' +
          '</div>' +
        '</div>';
      var copyBtn = global.document.getElementById('hp-copy-savings-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', function() {
          function markCopied(ok) {
            copyBtn.textContent = ok ? '✅ คัดลอกแล้ว' : '⚠️ คัดลอกไม่สำเร็จ';
            setTimeout(function() { copyBtn.textContent = '📋 คัดลอกยอด'; }, 1800);
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(copyMsg).then(function() { markCopied(true); }).catch(function() { markCopied(false); });
          } else {
            markCopied(false);
          }
        });
      }
      if (global.ChaomMascot) {
        var amtEl = global.document.getElementById('hp-savings-amount-val');
        global.ChaomMascot.animateAmount(amtEl, result.balance, ' บาท');
        global.ChaomMascot.setPose('savings', 'เช็กยอดออมทรัพย์เรียบร้อยแล้วครับ!');
      }
    } catch (_) {
      out.innerHTML = '<div class="hp-hint-box">ระบบเช็กยอดไม่พร้อม กรุณาลองใหม่</div>';
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function updateAdminPreview() {
    var titleEl = global.document.getElementById('hp-an-title');
    var countEl = global.document.getElementById('hp-an-title-count');
    if (countEl && titleEl) {
      countEl.textContent = String((titleEl.value || '').length) + ' / 120';
    }
    var box = global.document.getElementById('hp-admin-live-preview');
    if (!box) return;
    var bodyEl = global.document.getElementById('hp-an-body');
    var pinEl = global.document.getElementById('hp-an-pin');
    var title = (titleEl && titleEl.value.trim()) || 'หัวข้อประกาศตัวอย่าง';
    var body = (bodyEl && bodyEl.value.trim()) || 'ข้อความรายละเอียดประกาศจะแสดงตรงนี้แบบสด...';
    var pinned = !!(pinEl && pinEl.checked);
    var hasStoredImageNote = !selectedImagePreviewUrl && editingAnnouncement && editingAnnouncement.image_path && !removeExistingImage;
    box.innerHTML =
      '<div class="hp-news-card lg-glass" style="pointer-events:none;">' +
        (selectedImagePreviewUrl
          ? '<img class="hp-news-cover" src="' + esc(selectedImagePreviewUrl) + '" alt="">'
          : '<div class="hp-news-cover" aria-hidden="true">' + (hasStoredImageNote ? '🖼️' : '📣') + '</div>') +
        '<div class="hp-news-body">' +
          '<div class="hp-news-meta">' + (pinned ? '<span class="hp-pin-tag">ปักหมุด</span>' : '') + '<span>' + esc(formatThaiDate((editingAnnouncement && (editingAnnouncement.published_at || editingAnnouncement.updated_at)) || new Date().toISOString())) + '</span></div>' +
          '<div class="hp-news-title">' + esc(title) + '</div>' +
          '<div class="hp-news-excerpt">' + esc(body) + '</div>' +
        '</div>' +
      '</div>';
  }

  function syncAdminEditButtons() {
    var doc = global.document;
    var cancelBtn = doc.getElementById('hp-btn-cancel-edit');
    var clearImgBtn = doc.getElementById('hp-an-img-clear');
    var draftBtn = doc.getElementById('hp-btn-save-draft');
    var form = doc.getElementById('hp-admin-news-form');
    var submitBtn = form && form.querySelector ? form.querySelector('button[type="submit"]') : null;
    var isEdit = Boolean(editingAnnouncement && editingAnnouncement.id);
    var isPublishedEdit = Boolean(isEdit && editingAnnouncement.status === 'published');
    if (cancelBtn) cancelBtn.hidden = !isEdit;
    if (clearImgBtn) {
      clearImgBtn.hidden = !(isEdit && editingAnnouncement.image_path && !selectedImageFile);
      clearImgBtn.textContent = removeExistingImage ? 'ยกเลิกการลบรูปภาพเดิม' : 'ลบรูปภาพเดิม';
    }
    if (draftBtn) draftBtn.hidden = isPublishedEdit;
    if (submitBtn) {
      submitBtn.textContent = isPublishedEdit ? 'บันทึกการแก้ไข' : (isEdit ? 'บันทึกและเผยแพร่' : 'เผยแพร่ขึ้นหน้าแรก');
    }
  }

  function resetAnnouncementForm(clearMessage) {
    imgReadSeq++;
    editingAnnouncement = null;
    removeExistingImage = false;
    selectedImageFile = null;
    selectedImagePreviewUrl = '';
    var form = global.document.getElementById('hp-admin-news-form');
    if (form && form.reset) form.reset();
    if (clearMessage) {
      var msgEl = global.document.getElementById('hp-admin-news-msg');
      if (msgEl) msgEl.textContent = '';
    }
    syncAdminEditButtons();
    updateAdminPreview();
  }

  async function fetchAdminImagePreviewUrl(item, cfg) {
    if (!item || !item.id || !item.image_path || !cfg || !cfg.supabaseUrl || !cfg.anonKey) return '';
    try {
      var session = global.SchoolAuth && global.SchoolAuth.getSession ? await global.SchoolAuth.getSession() : null;
      var jwt = session && session.access_token ? session.access_token : '';
      if (!jwt) return '';
      var res = await fetch(cfg.supabaseUrl + '/functions/v1/portal-announcement-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + jwt },
        body: JSON.stringify({ id: item.id, mode: 'preview' })
      });
      if (!res.ok) return '';
      var data = await res.json().catch(function() { return null; });
      return (data && isAllowedSignedUrl(data.url, cfg.supabaseUrl)) ? data.url : '';
    } catch (_) {
      return '';
    }
  }

  function startEditAnnouncement(item) {
    if (!item || !item.id) return;
    imgReadSeq++;
    var seq = imgReadSeq;
    editingAnnouncement = {
      id: item.id,
      updated_at: item.updated_at || null,
      published_at: item.published_at || null,
      status: item.status || 'draft',
      image_path: item.image_path || null,
      image_alt: item.image_alt || ''
    };
    removeExistingImage = false;
    selectedImageFile = null;
    selectedImagePreviewUrl = '';
    var titleEl = global.document.getElementById('hp-an-title');
    var bodyEl = global.document.getElementById('hp-an-body');
    var pinEl = global.document.getElementById('hp-an-pin');
    var imgEl = global.document.getElementById('hp-an-img');
    var msgEl = global.document.getElementById('hp-admin-news-msg');
    if (titleEl) titleEl.value = item.title || '';
    if (bodyEl) bodyEl.value = item.body || '';
    if (pinEl) pinEl.checked = Boolean(item.pinned);
    if (imgEl) imgEl.value = '';
    if (msgEl) msgEl.textContent = 'กำลังแก้ไขประกาศ: ' + (item.title || '');
    syncAdminEditButtons();
    updateAdminPreview();
    if (item.image_path) {
      fetchAdminImagePreviewUrl(item, getConfig()).then(function(url) {
        if (seq !== imgReadSeq || !editingAnnouncement || editingAnnouncement.id !== item.id || !url) return;
        selectedImagePreviewUrl = url;
        updateAdminPreview();
      });
    }
    var modal = global.document.getElementById('hp-admin-news-modal');
    var sheet = modal && modal.querySelector ? modal.querySelector('.hp-modal-sheet') : null;
    if (sheet) sheet.scrollTop = 0;
    if (titleEl && titleEl.focus) titleEl.focus();
  }

  function formatFileSize(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function compressAnnouncementImage(file) {
    return new Promise(function(resolve, reject) {
      if (!global.document || !global.document.createElement || typeof global.Image !== 'function' || !global.URL || !global.URL.createObjectURL) {
        reject(new Error('unsupported'));
        return;
      }
      var objUrl = global.URL.createObjectURL(file);
      var img = new global.Image();
      img.onload = function() {
        try {
          global.URL.revokeObjectURL(objUrl);
          var maxDim = 1600;
          var w = img.naturalWidth || img.width || 1200;
          var h = img.naturalHeight || img.height || 800;
          if (w > maxDim || h > maxDim) {
            var scale = maxDim / Math.max(w, h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          var canvas = global.document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          if (!ctx) { reject(new Error('no_ctx')); return; }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          var attempts = [
            { type: 'image/webp', q: 0.86 },
            { type: 'image/webp', q: 0.72 },
            { type: 'image/jpeg', q: 0.84 },
            { type: 'image/jpeg', q: 0.68 },
            { type: 'image/jpeg', q: 0.54 }
          ];
          var idx = 0;
          function tryNext() {
            if (idx >= attempts.length) {
              reject(new Error('too_large'));
              return;
            }
            var a = attempts[idx++];
            canvas.toBlob(function(blob) {
              if (blob && ALLOWED_IMG_TYPES[blob.type] && blob.size <= TARGET_COMPRESSED_BYTES) {
                resolve(blob);
              } else {
                tryNext();
              }
            }, a.type, a.q);
          }
          tryNext();
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = function() {
        try { global.URL.revokeObjectURL(objUrl); } catch (_) {}
        reject(new Error('load_failed'));
      };
      img.src = objUrl;
    });
  }

  function handleAdminImageChange(e) {
    var seq = ++imgReadSeq;
    var msgEl = global.document.getElementById('hp-admin-news-msg');
    var file = e.target.files && e.target.files[0];
    if (!file) {
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      if (editingAnnouncement && editingAnnouncement.image_path && !removeExistingImage) {
        fetchAdminImagePreviewUrl(editingAnnouncement, getConfig()).then(function(url) {
          if (seq !== imgReadSeq || !editingAnnouncement || removeExistingImage || !url) return;
          selectedImagePreviewUrl = url;
          updateAdminPreview();
        });
      }
      syncAdminEditButtons();
      updateAdminPreview();
      return;
    }
    if (!INPUT_IMG_TYPES[file.type]) {
      e.target.value = '';
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      syncAdminEditButtons();
      updateAdminPreview();
      if (msgEl) msgEl.textContent = '❌ รองรับเฉพาะไฟล์รูปภาพ JPEG, PNG หรือ WebP';
      return;
    }
    if (ALLOWED_IMG_TYPES[file.type] && file.size <= MAX_IMG_BYTES) {
      removeExistingImage = false;
      selectedImageFile = file;
      syncAdminEditButtons();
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
        syncAdminEditButtons();
        updateAdminPreview();
        if (msgEl) msgEl.textContent = '❌ อ่านไฟล์รูปภาพไม่ได้ กรุณาลองเลือกไฟล์ใหม่อีกครั้ง';
      };
      reader.readAsDataURL(file);
      return;
    }

    if (msgEl) msgEl.textContent = 'กำลังปรับขนาดรูปภาพอัตโนมัติ (' + formatFileSize(file.size) + ')...';
    compressAnnouncementImage(file).then(function(optimized) {
      if (seq !== imgReadSeq) return;
      removeExistingImage = false;
      selectedImageFile = optimized;
      syncAdminEditButtons();
      if (msgEl) msgEl.textContent = '✅ ปรับขนาดรูปอัตโนมัติพร้อมอัปโหลด (' + formatFileSize(file.size) + ' → ' + formatFileSize(optimized.size) + ')';
      var reader2 = new FileReader();
      reader2.onload = function(ev) {
        if (seq !== imgReadSeq) return;
        selectedImagePreviewUrl = String(ev.target.result || '');
        updateAdminPreview();
      };
      reader2.readAsDataURL(optimized);
    }).catch(function() {
      if (seq !== imgReadSeq) return;
      e.target.value = '';
      selectedImageFile = null;
      selectedImagePreviewUrl = '';
      syncAdminEditButtons();
      updateAdminPreview();
      if (msgEl) msgEl.textContent = '❌ รูปภาพมีขนาดใหญ่เกินไปหรือไม่รองรับ กรุณาลองเลือกไฟล์ JPEG/PNG/WebP อื่น';
    });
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
    var cancelBtnEl = global.document.getElementById('hp-btn-cancel-edit');
    if (submitBtn) submitBtn.disabled = true;
    if (draftBtnEl) draftBtnEl.disabled = true;
    if (cancelBtnEl) cancelBtnEl.disabled = true;
    var isEdit = Boolean(editingAnnouncement && editingAnnouncement.id);
    var editStatus = editingAnnouncement ? editingAnnouncement.status : '';
    var shouldPublishAfterSave = Boolean(publishNow && editStatus !== 'published');
    if (msgEl) msgEl.textContent = isEdit ? 'กำลังบันทึกการแก้ไขประกาศ...' : 'กำลังบันทึกประกาศ...';
    var saved = null;
    try {
      var id = isEdit ? editingAnnouncement.id : ((global.crypto && global.crypto.randomUUID) ? global.crypto.randomUUID() : null);
      if (!id) throw new Error('เบราว์เซอร์ไม่รองรับการสร้างรหัสอ้างอิง');
      var version = isEdit ? (editingAnnouncement.updated_at || null) : null;
      var pData = { title: title, body: body, pinned: !!(pinEl && pinEl.checked) };
      if (selectedImageFile) {
        var ext = ALLOWED_IMG_TYPES[selectedImageFile.type];
        var session = global.SchoolAuth && global.SchoolAuth.getSession ? await global.SchoolAuth.getSession() : null;
        var jwt = session && session.access_token ? session.access_token : '';
        if (!jwt) throw new Error('AUTH_REQUIRED');
        var prepRes = await fetch(cfg.supabaseUrl + '/functions/v1/portal-announcement-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + jwt },
          body: JSON.stringify({ id: id, mode: 'upload', ext: ext })
        });
        var prep = await prepRes.json().catch(function() { return null; });
        var uploadedPath = prep && (prep.path || prep.image_path);
        if (!prepRes.ok || !prep || !prep.upload_url || !uploadedPath) {
          throw new Error('announcement_image_missing');
        }
        var putRes = await fetch(prep.upload_url, {
          method: 'PUT',
          headers: { 'Content-Type': selectedImageFile.type },
          body: selectedImageFile
        });
        if (!putRes.ok) throw new Error('announcement_image_missing');
        pData.image_path = uploadedPath;
        pData.image_alt = title.slice(0, 200);
      } else if (isEdit && removeExistingImage) {
        pData.image_path = null;
        pData.image_alt = null;
      }
      saved = await global.PortalAdminAuth.rpc('portal_announcement_manage', {
        p_action: 'save',
        p_id: id,
        p_version: version,
        p_data: pData
      });
      if (saved && saved.updated_at) {
        editingAnnouncement = {
          id: id,
          updated_at: saved.updated_at,
          published_at: saved.published_at || (editingAnnouncement && editingAnnouncement.published_at) || null,
          status: saved.status || editStatus || 'draft',
          image_path: ('image_path' in pData) ? pData.image_path : ((editingAnnouncement && editingAnnouncement.image_path) || null),
          image_alt: ('image_alt' in pData) ? pData.image_alt : ((editingAnnouncement && editingAnnouncement.image_alt) || '')
        };
        selectedImageFile = null;
        removeExistingImage = false;
        syncAdminEditButtons();
      }
      if (shouldPublishAfterSave && saved && saved.updated_at) {
        await global.PortalAdminAuth.rpc('portal_announcement_manage', {
          p_action: 'publish',
          p_id: id,
          p_version: saved.updated_at,
          p_data: null
        });
      }
      resetAnnouncementForm(false);
      if (msgEl) {
        if (isEdit) {
          msgEl.textContent = shouldPublishAfterSave
            ? '✅ บันทึกการแก้ไขและเผยแพร่แล้ว'
            : '✅ บันทึกการแก้ไขประกาศเรียบร้อยแล้ว';
        } else {
          msgEl.textContent = publishNow ? '✅ เผยแพร่ประกาศเรียบร้อยแล้ว' : '✅ บันทึกแบบร่างเรียบร้อยแล้ว';
        }
      }
      loadPublicAnnouncements();
      loadAdminAnnouncements();
    } catch (err) {
      if (saved) loadAdminAnnouncements();
      if (msgEl) msgEl.textContent = '❌ ' + (global.PortalAdminAuth && global.PortalAdminAuth.message ? global.PortalAdminAuth.message(err) : (err && err.message) || 'บันทึกไม่สำเร็จ');
    } finally {
      isSubmittingAnnouncement = false;
      if (submitBtn) submitBtn.disabled = false;
      if (draftBtnEl) draftBtnEl.disabled = false;
      if (cancelBtnEl) cancelBtnEl.disabled = false;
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
      adminItemsCache = items;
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
          return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--hairline);border-radius:10px;margin-bottom:6px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(item.title) + '</div>' +
              '<div style="font-size:11.5px;color:var(--ink-muted);">' + esc(statusLabels[item.status] || item.status) + (item.pinned ? ' · ปักหมุด' : '') + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">' +
              '<button type="button" class="hp-row-btn auth-secondary" data-hp-an-edit="1" data-hp-an-id="' + esc(item.id) + '" aria-label="แก้ไขประกาศ: ' + esc(item.title) + '">แก้ไข</button>' +
              '<button type="button" class="hp-row-btn auth-secondary" data-hp-an-act="' + toggleAction + '" data-hp-an-id="' + esc(item.id) + '" data-hp-an-ver="' + esc(item.updated_at || '') + '" aria-label="' + esc(toggleLabel + ': ' + item.title) + '">' + toggleLabel + '</button>' +
              '<button type="button" class="hp-row-btn auth-secondary" data-hp-an-act="delete" data-hp-an-id="' + esc(item.id) + '" data-hp-an-ver="' + esc(item.updated_at || '') + '" aria-label="ลบประกาศ: ' + esc(item.title) + '" style="color:var(--danger-text);">ลบ</button>' +
            '</div>' +
          '</div>';
        }).join('');
      listEl.querySelectorAll('[data-hp-an-edit]').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var item = adminItemsCache.find(function(x) { return String(x.id) === btn.dataset.hpAnId; });
          if (item) startEditAnnouncement(item);
        });
      });
      listEl.querySelectorAll('[data-hp-an-act]').forEach(function(btn) {
        btn.addEventListener('click', async function() {
          var act = btn.dataset.hpAnAct;
          var msgEl = global.document.getElementById('hp-admin-news-msg');
          if (act === 'delete' && btn.dataset.confirmDelete !== '1') {
            var baseDeleteLabel = btn.dataset.origAriaLabel || btn.getAttribute('aria-label') || 'ลบประกาศ';
            btn.dataset.origAriaLabel = baseDeleteLabel;
            btn.dataset.confirmDelete = '1';
            btn.textContent = 'กดซ้ำเพื่อลบ';
            btn.setAttribute('aria-label', 'กดซ้ำเพื่อยืนยัน' + baseDeleteLabel);
            if (msgEl) msgEl.textContent = 'กดปุ่ม "กดซ้ำเพื่อลบ" อีกครั้งภายใน 8 วินาทีเพื่อยืนยันการลบถาวร';
            if (btn._confirmTimer) clearTimeout(btn._confirmTimer);
            btn._confirmTimer = setTimeout(function() {
              btn.dataset.confirmDelete = '';
              btn.textContent = 'ลบ';
              btn.setAttribute('aria-label', baseDeleteLabel);
            }, 8000);
            return;
          }
          if (btn._confirmTimer) { clearTimeout(btn._confirmTimer); btn._confirmTimer = null; }
          btn.disabled = true;
          try {
            var actionRes = await global.PortalAdminAuth.rpc('portal_announcement_manage', {
              p_action: act,
              p_id: btn.dataset.hpAnId,
              p_version: btn.dataset.hpAnVer,
              p_data: null
            });
            if (editingAnnouncement && String(editingAnnouncement.id) === String(btn.dataset.hpAnId)) {
              if (act === 'delete') {
                resetAnnouncementForm(false);
              } else if (actionRes && actionRes.updated_at) {
                editingAnnouncement.updated_at = actionRes.updated_at;
                editingAnnouncement.status = actionRes.status || (act === 'publish' ? 'published' : 'withdrawn');
                syncAdminEditButtons();
              }
            }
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
      listEl.innerHTML = '<div class="hp-empty-box hp-error-box" style="margin-top:0;">' +
        '<span>โหลดรายการประกาศไม่สำเร็จ: ' + esc((global.PortalAdminAuth && global.PortalAdminAuth.message ? global.PortalAdminAuth.message(err) : err && err.message) || '') + '</span>' +
        '<button type="button" class="hp-retry-btn" data-hp-admin-retry>ลองโหลดใหม่</button>' +
      '</div>';
      var adminRetryBtn = listEl.querySelector && listEl.querySelector('[data-hp-admin-retry]');
      if (adminRetryBtn && adminRetryBtn.addEventListener) {
        adminRetryBtn.addEventListener('click', function() { loadAdminAnnouncements(); });
      }
    }
  }

  function init() {
    if (!global.document) return;
    captureParentLinkToken();

    var openSavingsBtn = global.document.getElementById('hp-open-savings-btn');
    if (openSavingsBtn) openSavingsBtn.addEventListener('click', openSavingsModal);

    var savingsForm = global.document.getElementById('hp-savings-form');
    if (savingsForm) savingsForm.addEventListener('submit', handleParentSavingsSubmit);
    loadRememberedCode();

    function openAdminNewsFlow(fromAdminModal) {
      var adminModal = global.document.getElementById('admin-modal');
      returnToAdminModal = Boolean(fromAdminModal && adminModal && adminModal.style && adminModal.style.display === 'flex');
      if (adminModal) adminModal.style.display = 'none';
      resetAnnouncementForm(true);
      openModal('hp-admin-news-modal');
      loadAdminAnnouncements();
    }

    var openAdminNewsBtn = global.document.getElementById('open-admin-news-btn');
    if (openAdminNewsBtn) {
      openAdminNewsBtn.addEventListener('click', function() { openAdminNewsFlow(true); });
    }
    var quickAdminNewsBtn = global.document.getElementById('portal-news-manage-btn');
    if (quickAdminNewsBtn) {
      quickAdminNewsBtn.addEventListener('click', function() { openAdminNewsFlow(false); });
    }

    ['hp-an-title', 'hp-an-body'].forEach(function(id) {
      var el = global.document.getElementById(id);
      if (el) el.addEventListener('input', updateAdminPreview);
    });
    var pinEl = global.document.getElementById('hp-an-pin');
    if (pinEl) pinEl.addEventListener('change', updateAdminPreview);
    var imgEl = global.document.getElementById('hp-an-img');
    if (imgEl) imgEl.addEventListener('change', handleAdminImageChange);
    var cancelEditBtn = global.document.getElementById('hp-btn-cancel-edit');
    if (cancelEditBtn) cancelEditBtn.addEventListener('click', function() { resetAnnouncementForm(true); });
    var clearImgBtn = global.document.getElementById('hp-an-img-clear');
    if (clearImgBtn) {
      clearImgBtn.addEventListener('click', function() {
        removeExistingImage = !removeExistingImage;
        selectedImageFile = null;
        selectedImagePreviewUrl = '';
        if (!removeExistingImage && editingAnnouncement && editingAnnouncement.image_path) {
          var seq = imgReadSeq;
          fetchAdminImagePreviewUrl(editingAnnouncement, getConfig()).then(function(url) {
            if (seq !== imgReadSeq || !editingAnnouncement || removeExistingImage || !url) return;
            selectedImagePreviewUrl = url;
            updateAdminPreview();
          });
        }
        syncAdminEditButtons();
        updateAdminPreview();
      });
    }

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
        var activeEl = global.document.activeElement;
        if (focusables.indexOf(activeEl) === -1) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && activeEl === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && activeEl === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    loadPublicAnnouncements();
    if (parentLinkToken) openSavingsModal();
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
    linkifySafe: linkifySafe,
    openSavingsModal: openSavingsModal,
    setPageInert: setPageInert,
    isHex64: function(v) { return HEX64_RE.test(String(v || '')); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
