import { lookupParentBalance, lookupPublicParentBalance } from './lookup.mjs';

const tokenPattern = /^[0-9a-f]{64}$/;
const encoder = new TextEncoder();

async function readBody(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let raw = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(raw + decoder.decode());
      bytes += value.byteLength;
      if (bytes > 512) {
        void reader.cancel().catch(() => {});
        return null;
      }
      raw += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function reply(status, data, corsOrigin = '') {
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Vary'] = 'Origin';
  }
  return Response.json(data, { status, headers });
}

async function hashToken(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

async function hashHex(value) {
  const bytes = await hashToken(value);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function createSavingsParentHandler({ url, serviceKey, ingressKey, mode, gasUrl, secret, publicOrigin = '', fetchImpl = fetch }) {
  const project = new URL(url);
  const test = mode === 'test';
  const local = test || mode === 'gateway-test';
  const allowedOrigin = typeof publicOrigin === 'string' && /^https:\/\/[a-z0-9.-]+$/i.test(publicOrigin.trim()) ? publicOrigin.trim() : '';
  const reachableProject = local ? ['localhost', '127.0.0.1', '[::1]'].includes(project.hostname)
    : project.protocol === 'https:' && /^[a-z0-9]+\.supabase\.co$/.test(project.hostname);
  const hasKey = tokenPattern.test(ingressKey ?? '') && ingressKey !== serviceKey;
  if (!reachableProject || !serviceKey || (!hasKey && !(mode === 'gateway' && allowedOrigin)) || !gasUrl || !secret) {
    throw new Error(test ? 'Savings parent requires an isolated TEST configuration' : 'Invalid savings parent gateway configuration');
  }
  const expected = hasKey ? hashToken(ingressKey) : null;
  async function rpc(name, body) {
    const result = await fetchImpl(new URL('/rest/v1/rpc/' + name, project), {
      method: 'POST', headers: {
        Authorization: 'Bearer ' + serviceKey, apikey: serviceKey,
        'Content-Type': 'application/json', 'Content-Profile': 'api'
      },
      body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000)
    });
    if (!result.ok) throw new Error('parent_lookup_unavailable');
    return result.json();
  }

  return async request => {
    const reqOrigin = request.headers.get('origin') || '';
    const corsOrigin = allowedOrigin && reqOrigin === allowedOrigin ? allowedOrigin : '';
    if (request.method === 'OPTIONS') {
      if (!corsOrigin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': corsOrigin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'content-type, apikey, x-portal-gateway-key',
          'Access-Control-Max-Age': '600',
          'Vary': 'Origin'
        }
      });
    }
    if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, corsOrigin);
    const supplied = request.headers.get(test ? 'x-portal-test-key' : 'x-portal-gateway-key');
    let keyVerified = false;
    if (expected && tokenPattern.test(supplied ?? '')) {
      const [actual, wanted] = await Promise.all([hashToken(supplied), expected]);
      let difference = 0;
      for (let i = 0; i < wanted.length; i++) difference |= actual[i] ^ wanted[i];
      keyVerified = difference === 0;
    }
    const browserVerified = !test && !local && Boolean(corsOrigin);
    if (!keyVerified && !browserVerified) return reply(401, { error: 'gateway_access_required' }, corsOrigin);

    if (local || browserVerified) try {
      const clientIp = (request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
      const sourceKey = local
        ? Array.from(await expected, byte => byte.toString(16).padStart(2, '0')).join('')
        : await hashHex('origin:' + corsOrigin + '|ip:' + clientIp);
      const allowed = await rpc('savings_parent_ingress_allow', { p_source_key: sourceKey });
      if (allowed === false) return reply(429, { error: 'too_many_requests' }, corsOrigin);
      if (allowed !== true) throw new Error('ingress_unavailable');
    } catch {
      return reply(502, { error: 'parent_lookup_unavailable' }, corsOrigin);
    }

    let body;
    try { body = await readBody(request); }
    catch { return reply(400, { error: 'invalid_request' }, corsOrigin); }
    if (!body || Object.getPrototypeOf(body) !== Object.prototype) return reply(400, { error: 'invalid_request' }, corsOrigin);

    try {
      if (body.action === 'exchange' && Object.keys(body).length === 2 &&
          typeof body.link_token === 'string' && tokenPattern.test(body.link_token)) {
        const session = await rpc('savings_parent_link_exchange', { p_link_token: body.link_token });
        if (!session) return reply(403, { error: 'parent_access_unavailable' }, corsOrigin);
        if (typeof session.session_token !== 'string' || !tokenPattern.test(session.session_token) ||
            typeof session.expires_at !== 'string') throw new Error('invalid_session');
        return reply(200, { session_token: session.session_token, expires_at: session.expires_at }, corsOrigin);
      }
      if (body.action === 'lookup' && Object.keys(body).length === 3 &&
          typeof body.session_token === 'string' && tokenPattern.test(body.session_token) &&
          typeof body.student_number === 'string' && /^[0-9]{1,24}$/.test(body.student_number)) {
        const result = await lookupParentBalance({
          sessionToken: body.session_token, studentNumber: body.student_number, gasUrl, secret, fetchImpl,
          authorize: (token, number) => rpc('savings_parent_authorize', { p_session_token: token, p_student_number: number })
        });
        return result ? reply(200, result, corsOrigin) : reply(403, { error: 'parent_access_unavailable' }, corsOrigin);
      }
      if (body.action === 'public_lookup' && Object.keys(body).length === 2 &&
          typeof body.student_number === 'string' && /^[0-9]{1,24}$/.test(body.student_number)) {
        const result = await lookupPublicParentBalance({
          studentNumber: body.student_number, gasUrl, secret, fetchImpl,
          resolveStudentKey: (number) => rpc('savings_parent_public_resolve', { p_student_number: number })
        });
        return result ? reply(200, result, corsOrigin) : reply(403, { error: 'parent_access_unavailable' }, corsOrigin);
      }
      return reply(400, { error: 'invalid_request' }, corsOrigin);
    } catch {
      return reply(502, { error: 'parent_lookup_unavailable' }, corsOrigin);
    }
  };
}

export function createSavingsParentTestHandler({testKey,...config}) {
  return createSavingsParentHandler({...config,mode:'test',ingressKey:testKey});
}

export function createSavingsParentGatewayHandler({gatewayKey,...config}) {
  return createSavingsParentHandler({...config,mode:'gateway',ingressKey:gatewayKey});
}

export function createSavingsParentLocalGatewayHandler({gatewayKey,...config}) {
  return createSavingsParentHandler({...config,mode:'gateway-test',ingressKey:gatewayKey});
}
