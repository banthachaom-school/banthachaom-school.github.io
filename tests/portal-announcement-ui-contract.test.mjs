import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/portal-homepage-features.js', import.meta.url), 'utf8');
const id = '00000000-0000-0000-0000-000000000001';
const path = id + '/00000000-0000-0000-0000-000000000002.jpg';
const bucketUrl = 'https://storage.example.test/signed-upload';

function mount() {
  const requests = [];
  const rpcCalls = [];
  const callbacks = new Map();
  const elements = new Map([
    ['hp-an-title', { value: 'ประกาศทดสอบ' }],
    ['hp-an-body', { value: 'รายละเอียดทดสอบ' }],
    ['hp-an-img', {}],
    ['hp-admin-news-form', { reset() {} }],
    ['hp-admin-news-msg', {}],
    ['hp-btn-save-draft', {}]
  ]);
  for (const [name, element] of elements) {
    element.addEventListener = (event, fn) => callbacks.set(name + ':' + event, fn);
  }
  const window = {
    SUPABASE_URL: 'https://backend.example.test',
    SUPABASE_ANON_KEY: 'synthetic-public-key',
    crypto: { randomUUID: () => id },
    document: {
      readyState: 'complete',
      documentElement: { dataset: { portalAnnouncementsApi: 'enabled' } },
      getElementById: name => elements.get(name) ?? null,
      querySelectorAll: () => [],
      addEventListener() {}
    },
    SchoolAuth: { getSession: async () => ({ access_token: 'synthetic-session' }) },
    PortalAdminAuth: {
      async rpc(name, args) {
        rpcCalls.push([name, args]);
        return { updated_at: '2026-12-08T00:00:00Z' };
      }
    }
  };
  runInNewContext(source, {
    window,
    FileReader: class { readAsDataURL() {} },
    async fetch(url, options) {
      requests.push({ url, options });
      if (url.endsWith('/portal-announcement-image')) {
        return { ok: true, json: async () => ({ path, upload_url: bucketUrl }) };
      }
      return { ok: true, json: async () => [] };
    }
  });
  return { requests, rpcCalls, callbacks, elements };
}

test('Portal reads public announcements from the api schema', () => {
  const { requests } = mount();
  const feed = requests.find(request => request.url.endsWith('/portal_announcement_feed'));
  assert.ok(feed);
  assert.equal(feed.options.method, 'POST');
  assert.equal(new Headers(feed.options.headers).get('Content-Profile'), 'api');
});

test('Portal uploads the image and saves the path returned by Edge', async () => {
  const { requests, rpcCalls, callbacks, elements } = mount();
  callbacks.get('hp-an-img:change')({ target: { files: [{ type: 'image/jpeg', size: 1 }] } });
  callbacks.get('hp-btn-save-draft:click')();
  await setImmediate();
  assert.ok(requests.some(request => request.url === bucketUrl && request.options.method === 'PUT'),
    elements.get('hp-admin-news-msg').textContent);
  assert.equal(rpcCalls[0]?.[0], 'portal_announcement_manage');
  assert.equal(rpcCalls[0]?.[1].p_data.image_path, path);
});

test('Portal announcement preview uses mode=preview (not admin) and linkifySafe blocks XSS', () => {
  assert.ok(!source.includes("mode: 'admin'"), 'Must use mode: preview matching Edge handler');
  assert.ok(source.includes("mode: 'preview'"), 'Must request mode: preview for admin image preview');
  const ctx = {};
  runInNewContext(source, { window: ctx });
  const safe = ctx.PortalHomepageFeatures.linkifySafe('ดูรายละเอียด https://example.com/form?a=1&b=2 และ <script>alert(1)</script> javascript:alert(2)');
  assert.ok(safe.includes('<a class="hp-body-link" href="https://example.com/form?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">'));
  assert.ok(!safe.includes('<script>'));
  assert.ok(!safe.includes('href="javascript:'));
});
