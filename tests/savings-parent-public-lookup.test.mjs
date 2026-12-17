import test from 'node:test';
import assert from 'node:assert/strict';
import { createSavingsParentGatewayHandler } from '../supabase/functions/savings-parent/handler.mjs';

const gatewayKey = 'a'.repeat(64);
const origin = 'https://banthachaom-school.github.io';
const edge = 'https://fixture.supabase.co';
const gasUrl = 'https://script.google.com/macros/s/FIXTURE_SAVINGS/exec';

test('public_lookup enforces origin, IP rate limit, student number format, and returns only balance', async () => {
  let ingressAllowed = true;
  const backend = createSavingsParentGatewayHandler({
    url: edge,
    serviceKey: 'fixture-service-key',
    gatewayKey,
    publicOrigin: origin,
    gasUrl,
    secret: 'fixture-hmac-secret',
    fetchImpl: async (url, init) => {
      const u = new URL(url);
      if (u.pathname.endsWith('/savings_parent_ingress_allow')) {
        return Response.json(ingressAllowed);
      }
      if (u.pathname.endsWith('/savings_parent_public_resolve')) {
        const body = JSON.parse(init.body);
        if (body.p_student_number === '00142' || body.p_student_number === '142') {
          return Response.json('S170001');
        }
        return Response.json(null);
      }
      if (u.origin === 'https://script.google.com') {
        const env = JSON.parse(init.body);
        assert.equal(env.action, 'getParentSavingsBalance');
        assert.equal(JSON.parse(env.payloadJson).studentKey, 'S170001');
        return Response.json({ ok: true, balance: 1250 });
      }
      throw new Error('Unexpected fetch URL: ' + u.toString());
    }
  });

  const makeReq = (payload, reqOrigin = origin) => new Request(edge + '/functions/v1/savings-parent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: reqOrigin, 'cf-connecting-ip': '192.0.2.55' },
    body: JSON.stringify(payload)
  });

  // Wrong origin rejected
  const badOrigin = await backend(makeReq({ action: 'public_lookup', student_number: '00142' }, 'https://evil.example'));
  assert.equal(badOrigin.status, 401);

  // Invalid student number rejected
  const badNum = await backend(makeReq({ action: 'public_lookup', student_number: 'abc' }));
  assert.equal(badNum.status, 400);

  // Rate limit enforced
  ingressAllowed = false;
  const limited = await backend(makeReq({ action: 'public_lookup', student_number: '00142' }));
  assert.equal(limited.status, 429);
  ingressAllowed = true;

  // Unknown student returns 403 without leaking details
  const unknown = await backend(makeReq({ action: 'public_lookup', student_number: '99999' }));
  assert.equal(unknown.status, 403);

  // Valid student returns 200 with ONLY { balance }
  const ok = await backend(makeReq({ action: 'public_lookup', student_number: '00142' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await ok.json(), { balance: 1250 });
});
