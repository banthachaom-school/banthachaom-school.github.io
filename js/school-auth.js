(function(global) {
  'use strict';

  var SUPABASE_URL = 'https://cgwtgqyllalaogdgyxlo.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNnd3RncXlsbGFsYW9nZGd5eGxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyMDc2MDYsImV4cCI6MjA5NTc4MzYwNn0.hDZPSLM8SVsTDwjpT3-yAhxgBc6b1sX3Tay_HRfyf78';
  var STORAGE_KEY = 'school.auth.session.v1';
  var REFRESH_MARGIN_MS = 60 * 1000;
  var refreshPromise = null;
  var oauthCallbackPromise = null;
  var oauthCallbackError = null;

  function authError(message, code) {
    var error = new Error(message);
    error.code = code || 'AUTH_ERROR';
    return error;
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var value = JSON.parse(raw);
      return value && value.access_token && value.refresh_token ? value : null;
    } catch (_) { return null; }
  }

  function writeSession(session) {
    if (!session || !session.access_token || !session.refresh_token) throw authError('ข้อมูลการเข้าสู่ระบบไม่สมบูรณ์');
    var expiresIn = Number(session.expires_in) || 3600;
    session.expires_at_ms = Date.now() + expiresIn * 1000;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    global.dispatchEvent(new CustomEvent('school-auth-changed', { detail: { signedIn: true } }));
    return session;
  }

  function clearSession() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    global.dispatchEvent(new CustomEvent('school-auth-changed', { detail: { signedIn: false } }));
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function() { controller.abort(); }, timeoutMs || 25000) : null;
    if (controller) options.signal = controller.signal;
    try {
      return await fetch(url, options);
    } catch (error) {
      if (error && error.name === 'AbortError') throw authError('การเชื่อมต่อหมดเวลา กรุณาลองใหม่', 'NETWORK_ERROR');
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function authFetch(path, body, accessToken, method = 'POST') {
    var headers = { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
    if (accessToken) headers.Authorization = 'Bearer ' + accessToken;
    var response = await fetchWithTimeout(SUPABASE_URL + path, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    var result = await response.json().catch(function() { return {}; });
    if (!response.ok) {
      var message = result.msg || result.message || result.error_description || 'เข้าสู่ระบบไม่สำเร็จ';
      var err = authError(message, response.status === 401 ? 'AUTH_REQUIRED' : 'AUTH_ERROR');
      err.httpStatus = response.status;
      throw err;
    }
    return result;
  }

  function currentCallbackUrl() {
    var url = new URL(global.location.href);
    url.hash = '';
    url.search = '';
    return url.toString();
  }

  function clearOAuthFragment() {
    if (!global.history || typeof global.history.replaceState !== 'function') return;
    global.history.replaceState(null, global.document ? global.document.title : '',
      global.location.pathname + global.location.search);
  }

  async function fetchCurrentUser(accessToken) {
    var response = await fetchWithTimeout(SUPABASE_URL + '/auth/v1/user', {
      method: 'GET',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + accessToken }
    });
    var result = await response.json().catch(function() { return {}; });
    if (!response.ok || !result.id) throw authError('ไม่สามารถอ่านข้อมูลบัญชี Google ได้', 'AUTH_ERROR');
    return result;
  }

  async function handleOAuthCallback() {
    var raw = String(global.location.hash || '').replace(/^#/, '');
    if (!raw) return null;
    var params = new URLSearchParams(raw);
    var callbackError = params.get('error_description') || params.get('error');
    if (callbackError) {
      clearOAuthFragment();
      oauthCallbackError = authError('Google ไม่อนุญาตให้เข้าสู่ระบบ หรือบัญชียังไม่ได้ขึ้นทะเบียน', 'AUTH_ERROR');
      return null;
    }
    var accessToken = params.get('access_token');
    var refreshToken = params.get('refresh_token');
    if (!accessToken && !refreshToken) return null;
    clearOAuthFragment();
    if (!accessToken || !refreshToken) {
      oauthCallbackError = authError('ข้อมูลตอบกลับจาก Google ไม่สมบูรณ์', 'AUTH_ERROR');
      return null;
    }
    try {
      return writeSession({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: Number(params.get('expires_in')) || 3600,
        token_type: params.get('token_type') || 'bearer',
        user: await fetchCurrentUser(accessToken)
      });
    } catch (error) {
      clearSession();
      oauthCallbackError = error;
      return null;
    }
  }

  function signInWithGoogle(options) {
    var redirectTo = options && options.redirectTo ? String(options.redirectTo) : currentCallbackUrl();
    var authorizeUrl = SUPABASE_URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirectTo);
    var target = global.top && global.top.location ? global.top : global;
    target.location.assign(authorizeUrl);
    return Promise.resolve();
  }

  async function ensureOAuthCallback() {
    if (!oauthCallbackPromise) oauthCallbackPromise = handleOAuthCallback();
    await oauthCallbackPromise;
    if (oauthCallbackError) {
      var error = oauthCallbackError;
      oauthCallbackError = null;
      throw error;
    }
  }

  async function refreshSession() {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async function() {
      var current = readSession();
      if (!current) throw authError('กรุณาเข้าสู่ระบบ', 'AUTH_REQUIRED');
      try {
        return writeSession(await authFetch('/auth/v1/token?grant_type=refresh_token', { refresh_token: current.refresh_token }));
      } catch (error) {
        var status = error && Number(error.httpStatus);
        if (status === 400 || status === 401 || status === 403) {
          clearSession();
          throw authError('สิทธิ์เข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'AUTH_REQUIRED');
        }
        throw authError('เชื่อมต่อระบบยืนยันตัวตนไม่สำเร็จชั่วคราว กรุณาลองใหม่เมื่ออินเทอร์เน็ตพร้อม', 'AUTH_TRANSIENT');
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }

  async function getSession() {
    await ensureOAuthCallback();
    var session = readSession();
    if (!session) return null;
    if (Number(session.expires_at_ms || 0) > Date.now() + REFRESH_MARGIN_MS) return session;
    return refreshSession();
  }

  async function requireSession() {
    var session = await getSession();
    if (!session) throw authError('กรุณาเข้าสู่ระบบ', 'AUTH_REQUIRED');
    return session;
  }

  async function listTotpFactors() {
    const session = await requireSession();
    const user = await authFetch('/auth/v1/user', undefined, session.access_token, 'GET');
    return (user.factors || []).filter(factor => factor.factor_type === 'totp' && factor.status === 'verified');
  }

  async function enrollTotp() {
    const session = await requireSession();
    return authFetch('/auth/v1/factors', {
      factor_type: 'totp', friendly_name: 'School Portal ' + newRequestId().slice(0, 8)
    }, session.access_token);
  }

  async function verifyTotp(factorId, code) {
    const session = await requireSession();
    const path = '/auth/v1/factors/' + encodeURIComponent(factorId);
    const challenge = await authFetch(path + '/challenge', {}, session.access_token);
    const verified = await authFetch(path + '/verify', {
      challenge_id: challenge.id, code: code
    }, session.access_token);
    if (readSession()?.access_token !== session.access_token) {
      throw authError('เซสชันเปลี่ยนแล้ว กรุณาเปิดหน้าต่างยืนยันใหม่');
    }
    writeSession(verified);
  }

  async function signOut() {
    var session = readSession();
    clearSession();
    if (!session) return;
    try { await authFetch('/auth/v1/logout', undefined, session.access_token); } catch (_) {}
  }

  async function rpc(name, body, schema) {
    var session = await requireSession();
    var response = await fetchWithTimeout(SUPABASE_URL + '/rest/v1/rpc/' + encodeURIComponent(name), {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': 'application/json',
        ...(schema ? { 'Content-Profile': schema } : {})
      },
      body: JSON.stringify(body || {})
    });
    var result = await response.json().catch(function() { return {}; });
    if (response.status === 401) {
      clearSession();
      throw authError('สิทธิ์เข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'AUTH_REQUIRED');
    }
    if (!response.ok) {
      const error = authError(result.message || 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้', response.status === 403 ? 'FORBIDDEN' : 'RPC_ERROR');
      error.httpStatus = response.status;
      error.serverCode = result.code;
      error.serverDetails = result.details;
      throw error;
    }
    return result;
  }

  async function getGatewayContext(moduleName) {
    return rpc('gateway_context', { p_module: String(moduleName || '') });
  }

  function newRequestId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID().replace(/-/g, '_');
    var bytes = new Uint8Array(18);
    global.crypto.getRandomValues(bytes);
    return Array.from(bytes).map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  async function callGateway(moduleName, action, payload, options) {
    var session = await requireSession();
    var requestId = options && options.requestId ? String(options.requestId) : newRequestId();
    var timeoutMs = moduleName === 'sarabun' && action === 'inspectOperation' ? 135000 : moduleName === 'sarabun' && (action === 'uploadDoc' || action === 'uploadAttachment') ? 110000 : 25000;
    var response = await fetchWithTimeout(SUPABASE_URL + '/functions/v1/school-gas-gateway', {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ module: moduleName, action: action, requestId: requestId, payload: payload || {} })
    }, timeoutMs);
    var result = await response.json().catch(function() { return { ok: false, error: 'ข้อมูลตอบกลับไม่ถูกต้อง' }; });
    if (response.status === 401) {
      clearSession();
      throw authError('สิทธิ์เข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'AUTH_REQUIRED');
    }
    if (!response.ok) throw authError(result.error || 'ไม่สามารถดำเนินการได้', response.status === 403 ? 'FORBIDDEN' : 'GATEWAY_ERROR');
    return result;
  }

  global.SchoolAuth = Object.freeze({
    projectUrl: SUPABASE_URL,
    signInWithGoogle: signInWithGoogle,
    handleOAuthCallback: ensureOAuthCallback,
    signOut: signOut,
    listTotpFactors: listTotpFactors,
    enrollTotp: enrollTotp,
    verifyTotp: verifyTotp,
    getSession: getSession,
    requireSession: requireSession,
    callRpc: rpc,
    getGatewayContext: getGatewayContext,
    callGateway: callGateway,
    newRequestId: newRequestId,
    clearSession: clearSession
  });
})(window);
