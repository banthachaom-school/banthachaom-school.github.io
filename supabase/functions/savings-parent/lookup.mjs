// Server-only lookup. The caller must apply a request limit before calling this.
const encoder = new TextEncoder();
const scope = 'savings:parent-balance';
const action = 'getParentSavingsBalance';
const opaqueActor = '00000000-0000-4000-8000-000000000001';

function base64Url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function fetchSignedGasBalance({ studentKey, gasUrl, secret, fetchImpl = fetch }) {
  if (typeof studentKey !== 'string' || !/^S[0-9]{1,127}$/.test(studentKey)) return null;

  const endpoint = new URL(gasUrl);
  if (endpoint.origin !== 'https://script.google.com' ||
      !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname) ||
      endpoint.search || endpoint.hash || !secret) throw new Error('parent_lookup_unavailable');
  const ts = Date.now();
  const nonce = crypto.randomUUID().replaceAll('-', '');
  const requestId = crypto.randomUUID().replaceAll('-', '');
  const payloadJson = JSON.stringify({ studentKey });
  const contextJson = JSON.stringify({ capabilities: [scope] });
  const digest = async text => base64Url(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
  const canonical = [ts, nonce, requestId, opaqueActor, action, await digest(payloadJson), await digest(contextJson)].join('\n');
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = base64Url(await crypto.subtle.sign('HMAC', key, encoder.encode(canonical)));
  const signal = AbortSignal.timeout(10000);
  let response = await fetchImpl(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ts, nonce, requestId, actorId: opaqueActor, action, payloadJson, contextJson, signature }),
    redirect: 'manual', signal
  });
  if (response.status === 302 || response.status === 303) {
    const redirect = new URL(response.headers.get('location') ?? '', endpoint);
    if (redirect.origin !== 'https://script.googleusercontent.com') throw new Error('parent_lookup_unavailable');
    response = await fetchImpl(redirect,{ method: 'GET', redirect: 'error', signal });
  }
  if (!response.ok) throw new Error('parent_lookup_unavailable');
  const result = await response.json();
  if (result?.ok === false && result.error === 'student_unavailable') return null;
  if (result?.ok !== true || !Number.isFinite(result.balance)) throw new Error('parent_lookup_unavailable');
  return { balance: result.balance };
}

export async function lookupParentBalance({ sessionToken, studentNumber, authorize, gasUrl, secret, fetchImpl = fetch }) {
  if (typeof sessionToken !== 'string' || !/^[a-f0-9]{64}$/.test(sessionToken) ||
      typeof studentNumber !== 'string' || !/^[0-9]{1,24}$/.test(studentNumber)) return null;

  // The caller supplies only the official number. The RPC resolves the ledger key.
  const studentKey = await authorize(sessionToken, studentNumber);
  return fetchSignedGasBalance({ studentKey, gasUrl, secret, fetchImpl });
}

export async function lookupPublicParentBalance({ studentNumber, resolveStudentKey, gasUrl, secret, fetchImpl = fetch }) {
  if (typeof studentNumber !== 'string' || !/^[0-9]{1,24}$/.test(studentNumber)) return null;
  const studentKey = await resolveStudentKey(studentNumber);
  return fetchSignedGasBalance({ studentKey, gasUrl, secret, fetchImpl });
}
