import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { createFlagshipHandler } from '../platform/flagship/cloudflare/handler.mjs';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');

const DOMAIN = 'trillionaitech.com';
const CATALOGUE = [
  ['appforge', 'AppForge', 'Create websites, apps and custom software from a business brief.', 'in_development'],
  ['marketing', 'TrillionAI Marketing', 'Branding, campaigns, customer acquisition and marketing automation.', 'in_development'],
  ['manager', 'TrillionAI Manager', 'Business administration, customer management, scheduling and operations.', 'in_development'],
  ['testlab', 'TrillionAI TestLab', 'Software testing, verification, quality assurance and compatibility.', 'in_development'],
  ['trillionengine', 'TrillionEngine', 'Game development and interactive real-time experiences.', 'planned'],
  ['audit', 'TrillionAI Audit', 'Audit evidence, accountability and compliance support.', 'in_development'],
  ['observability', 'TrillionAI Observability', 'Monitoring, telemetry, performance and operational intelligence.', 'in_development'],
  ['education', 'TrillionAI Education', 'Practical software, automation and AI skills development.', 'planned'],
  ['trillionos-security', 'TrillionOS-Security', 'Cybersecurity, infrastructure protection and system resilience.', 'in_development'],
];
const SUBJECTS = {
  version: 1,
  note: 'test fixture',
  subjects: [
    ...CATALOGUE.map((row) => row[0]),
    'not-sure', 'website-development', 'website-redesign', 'mobile-apps', 'custom-software',
    'game-development', 'business-automation', 'service-marketing', 'security-review',
  ],
};
const MANIFEST = {
  package: 'trillionaitech-flagship-cloudflare-release',
  version: 1,
  domain: DOMAIN,
  entrypoint: null,
  routes: {
    homepage: '/',
    reserved: ['/index.html'],
    pages: ['/'],
    modules: ['/domain-plan.mjs', '/storefront-entry.mjs'],
    files: ['/assets/assets/brand/hero.jpg', '/flutter_bootstrap.js', '/main.dart.js', '/version.json'],
  },
  files: [],
  totals: { files: 0, bytes: 0 },
};

function legacySpy() {
  const calls = [];
  return {
    calls,
    handler: {
      async fetch(request, env, ctx) {
        calls.push({ request, env, ctx });
        return new Response('legacy', { status: 200, headers: { 'x-legacy': 'yes' } });
      },
    },
  };
}

function fakeAssets(files) {
  const requested = [];
  return {
    requested,
    binding: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        requested.push({ path, method: request.method });
        const body = files[path];
        if (body === undefined) return new Response('missing', { status: 404 });
        const type = path.endsWith('.html') ? 'text/html; charset=utf-8'
          : path.endsWith('.js') ? 'text/javascript; charset=utf-8'
            : path.endsWith('.json') ? 'application/json; charset=utf-8'
              : 'image/jpeg';
        return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: { 'content-type': type } });
      },
    },
  };
}

const ASSET_FILES = {
  '/flagship-home.html': '<!doctype html><title>TrillionAI Tech</title><script type="module" src="/storefront-entry.mjs"></script>',
  '/main.dart.js': 'console.log("flutter");',
  '/flutter_bootstrap.js': '/* bootstrap */',
  '/version.json': '{"version":"1.0.0"}',
  '/assets/assets/brand/hero.jpg': 'jpeg-bytes',
  '/domain-plan.mjs': 'export const domain = "trillionaitech.com";',
  '/storefront-entry.mjs': '/* entry */',
};

function build(overrides = {}) {
  const legacy = overrides.legacy ?? legacySpy();
  const assets = overrides.assets ?? fakeAssets(ASSET_FILES);
  const consulted = [];
  const consult = overrides.consult ?? ((question) => {
    consulted.push(question);
    return { reply: 'AppForge builds websites and apps.', context: 'appforge', action: 'none' };
  });
  const handler = createFlagshipHandler({
    legacy: legacy.handler,
    manifest: overrides.manifest ?? MANIFEST,
    catalogue: overrides.catalogue ?? CATALOGUE,
    subjects: overrides.subjects ?? SUBJECTS,
    consult,
  });
  return { handler, legacy, assets, consulted, env: { FLAGSHIP_ASSETS: assets.binding } };
}

const request = (url, init) => new Request(url, init);

test('serves the apex homepage from the assets binding with indexable metadata and recovery', async () => {
  const { handler, legacy, assets, env } = build();
  const response = await handler.fetch(request('https://trillionaitech.com/'), env, {});
  assert.equal(response.status, 200);
  const shell = await response.text(); assert.match(shell, /flutter-first-frame/); assert.match(shell, /flutter_bootstrap/); assert.doesNotMatch(shell, /storefront-entry/);
  assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-robots-tag'), 'index, follow');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(assets.requested, [{ path: '/flagship-home.html', method: 'GET' }]);
  assert.equal(legacy.calls.length, 0);

  const head = await handler.fetch(request('https://trillionaitech.com/', { method: 'HEAD' }), env, {});
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('serves allowlisted files and blocks unknown file paths', async () => {
  const { handler, legacy, env } = build();
  for (const path of ['/main.dart.js', '/flutter_bootstrap.js', '/version.json',
    '/assets/assets/brand/hero.jpg']) {
    const response = await handler.fetch(request('https://trillionaitech.com' + path), env, {});
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('cache-control'), 'private, no-cache', path);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow', path);
    assert.equal(await response.text(), ASSET_FILES[path], path);
  }
  assert.equal(legacy.calls.length, 0);

  for (const path of ['/flagship-home.html', '/assets/other.png', '/main.dart.js.map', '/anything']) {
    const response = await handler.fetch(request('https://trillionaitech.com' + path), env, {});
    assert.equal(response.status, 404, path);
  }
  assert.equal(legacy.calls.length, 0);
});

test('both public hosts permanently retire sales pages and the bookmark redirect', async () => {
  const { handler, legacy, env } = build();
  for (const host of [DOMAIN, 'www.' + DOMAIN]) {
    const get = (path, method = 'GET') => handler.fetch(request('https://' + host + path, { method }), env, {});
    for (const path of ['/index.html', '/INDEX', '/shop', '/store/', '/SHOP/offer', '/learn/article.html',
      '/free/ai-business-clarity-check.html', '/ai-business-starter-kit.html', '/app.js', '/boot.js', '/domain-plan.mjs']) {
      for (const method of ['GET', 'HEAD', 'POST']) {
        const response = await get(path + '?ref=old', method);
        assert.equal(response.status, 410, path);
        assert.equal(response.headers.get('location'), null);
        assert.equal(await response.text(), method === 'HEAD' ? '' : 'Gone');
      }
    }
    for (const path of ['/', '/storefront-entry.mjs', '/sitemap.xml', '/robots.txt']) {
      const response = await get(path);
      assert.equal(response.status, 200, path);
      const body = await response.text();
      assert.doesNotMatch(body, /index\.html|#shop|location\.replace|previousBookmark|\/learn\//);
      if (path === '/' || path.endsWith('.mjs')) assert.match(body, /flutter_bootstrap\.js/);
    }
  }
  assert.equal(legacy.calls.length, 0);
});

test('passes only the receipt, policy and verification requests untouched', async () => {
  const { handler, legacy, env } = build();
  const ctx = { waitUntil() {} };
  const cases = [
    ['https://www.trillionaitech.com/downloads/r/example', 'GET'],
    ['https://trillionaitech.com/api/stripe-webhook', 'POST'],
    ['https://trillionaitech.com/courses/starter-course.js', 'GET'],
    ['https://trillionaitech.com/downloads/r/token', 'GET'],
    ['https://trillionaitech.com/privacy.html', 'GET'],
    ['https://trillionaitech.com/refunds.html', 'GET'],
    ['https://trillionaitech.com/.well-known/security.txt', 'GET'],
  ];
  for (const [url, method] of cases) {
    const incoming = request(url, method === 'POST' ? { method, body: 'x' } : undefined);
    const response = await handler.fetch(incoming, env, ctx);
    assert.equal(response.headers.get('x-legacy'), 'yes', url);
    const call = legacy.calls.at(-1);
    assert.equal(call.request, incoming, url);
    assert.equal(call.env, env, url);
    assert.equal(call.ctx, ctx, url);
  }
  assert.equal(legacy.calls.length, cases.length);
});

test('redirects published pages to the hash route and keeps the query', async () => {
  const { handler, legacy, env } = build();
  const about = await handler.fetch(request('https://trillionaitech.com/about'), env, {});
  assert.equal(about.status, 302);
  assert.equal(about.headers.get('location'), '/#/about');
  assert.equal(about.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(about.headers.get('cache-control'), 'no-store');

  const product = await handler.fetch(request('https://trillionaitech.com/products/appforge?x=1'), env, {});
  assert.equal(product.status, 302);
  assert.equal(product.headers.get('location'), '/?x=1#/products/appforge');

  const service = await handler.fetch(request('https://trillionaitech.com/services/marketing/'), env, {});
  assert.equal(service.status, 302);
  assert.equal(service.headers.get('location'), '/#/services/marketing');

  const head = await handler.fetch(request('https://trillionaitech.com/faq', { method: 'HEAD' }), env, {});
  assert.equal(head.status, 302);

  const post = await handler.fetch(request('https://trillionaitech.com/about', { method: 'POST', body: 'x' }), env, {});
  assert.equal(post.status, 404);

  const www = await handler.fetch(request('https://www.trillionaitech.com/about'), env, {});
  assert.equal(www.headers.get('location'), '/#/about');
  assert.equal(legacy.calls.length, 0);
});

test('rejects unknown API paths instead of forwarding them', async () => {
  const { handler, legacy, env } = build();
  for (const [url, method] of [['https://trillionaitech.com/api/v1/unknown', 'GET'],
    ['https://trillionaitech.com/api/v1/unknown', 'POST'],
    ['https://trillionaitech.com/api/v1/consultation/other', 'GET']]) {
    const response = await handler.fetch(request(url, method === 'POST' ? { method, body: '{}' } : undefined), env, {});
    assert.equal(response.status, 404, url);
    assert.deepEqual(await response.json(), { error: 'not_found' });
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.equal(legacy.calls.length, 0);
});

test('serves the catalogue with nine products and closed checkout', async () => {
  const { handler, legacy, env } = build();
  const response = await handler.fetch(request('https://trillionaitech.com/api/v1/catalogue'), env, {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.version, 1);
  assert.equal(body.acceptingEnquiries, false);
  assert.equal(body.checkout, false);
  assert.equal(body.products.length, 9);
  assert.deepEqual(body.products[0], {
    slug: 'appforge', name: 'AppForge',
    tagline: 'Create websites, apps and custom software from a business brief.',
    stage: 'in_development',
  });
  assert.equal(body.products.find((p) => p.slug === 'trillionengine').stage, 'planned');
  assert.deepEqual(body.enquirySubjects, SUBJECTS.subjects);

  const etag = response.headers.get('etag');
  assert.match(etag, /^"[0-9a-f]{64}"$/);
  const cached = await handler.fetch(request('https://trillionaitech.com/api/v1/catalogue', {
    headers: { 'if-none-match': etag },
  }), env, {});
  assert.equal(cached.status, 304);
  assert.equal(await cached.text(), '');

  const post = await handler.fetch(request('https://trillionaitech.com/api/v1/catalogue', { method: 'POST', body: '{}' }), env, {});
  assert.equal(post.status, 405);
  assert.deepEqual(await post.json(), { error: 'get_only' });
  assert.equal(legacy.calls.length, 0);
});

test('closes intake, slots and booking', async () => {
  const { handler, legacy, env } = build();
  const intake = await handler.fetch(request('https://trillionaitech.com/api/v1/enquiries', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  }), env, {});
  assert.equal(intake.status, 503);
  assert.deepEqual(await intake.json(), { error: 'intake_closed' });

  const intakeGet = await handler.fetch(request('https://trillionaitech.com/api/v1/enquiries'), env, {});
  assert.equal(intakeGet.status, 405);

  const slots = await handler.fetch(request('https://trillionaitech.com/api/v1/consultation/slots'), env, {});
  assert.equal(slots.status, 503);
  assert.deepEqual(await slots.json(), { error: 'calendar_closed' });
  assert.equal(slots.headers.get('cache-control'), 'no-store');

  const book = await handler.fetch(request('https://trillionaitech.com/api/v1/consultation/book', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  }), env, {});
  assert.equal(book.status, 503);
  assert.deepEqual(await book.json(), { error: 'calendar_closed' });

  const bookGet = await handler.fetch(request('https://trillionaitech.com/api/v1/consultation/book'), env, {});
  assert.equal(bookGet.status, 405);
  assert.equal(legacy.calls.length, 0);
});

test('answers chat with the injected consult function', async () => {
  const { handler, legacy, consulted, env } = build();
  const response = await handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
    method: 'POST',
    headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'What does AppForge do?', locale: 'en' }),
  }), env, {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    reply: 'AppForge builds websites and apps.', context: 'appforge', action: 'none',
  });
  assert.deepEqual(consulted, [{ message: 'What does AppForge do?', locale: 'en', context: undefined }]);

  const spanish = await handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
    method: 'POST',
    headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'Que hace AppForge?', locale: 'es', context: 'appforge' }),
  }), env, {});
  assert.equal(spanish.status, 200);
  assert.deepEqual(consulted.at(-1), { message: 'Que hace AppForge?', locale: 'es', context: 'appforge' });
  assert.equal(legacy.calls.length, 0);
});

test('rejects chat requests that are not same-origin bounded JSON', async () => {
  const { handler, consulted, env } = build();
  const post = (headers, body) => handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
    method: 'POST', headers, body,
  }), env, {});
  const json = { 'content-type': 'application/json' };

  assert.equal((await post(json, JSON.stringify({ message: 'hi', locale: 'en' }))).status, 403);
  assert.equal((await post({ ...json, origin: 'https://evil.example' }, JSON.stringify({ message: 'hi', locale: 'en' }))).status, 403);
  assert.equal((await post({ origin: 'https://trillionaitech.com', 'content-type': 'text/plain' }, 'hi')).status, 415);
  assert.equal((await handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat'), env, {})).status, 405);

  const origin = { origin: 'https://trillionaitech.com', ...json };
  assert.equal((await post(origin, 'not json')).status, 400);
  assert.equal((await post(origin, JSON.stringify({ message: 'hi', locale: 'fr' }))).status, 422);
  assert.equal((await post(origin, JSON.stringify({ message: '   ', locale: 'en' }))).status, 422);
  assert.equal((await post(origin, JSON.stringify({ message: 'hi', locale: 'en', extra: 1 }))).status, 422);
  assert.equal((await post(origin, JSON.stringify({ message: 'hi', locale: 'en', context: 'BAD CONTEXT' }))).status, 422);
  assert.equal((await post(origin, JSON.stringify({ message: 'x'.repeat(801), locale: 'en' }))).status, 422);
  assert.equal((await post(origin, '{"message":"hi","locale":"en","locale":"es"}')).status, 422);
  assert.equal((await post(origin, JSON.stringify({ message: 'x'.repeat(13000), locale: 'en' }))).status, 413);
  assert.equal(consulted.length, 0);
});

test('fails closed when the consult function throws or answers nonsense', async () => {
  const throwing = build({ consult: () => { throw new Error('boom'); } });
  const failed = await throwing.handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
    method: 'POST',
    headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'hello', locale: 'en' }),
  }), throwing.env, {});
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), { error: 'unconfirmed' });

  const nonsense = build({ consult: () => ({ reply: 'x' }) });
  const bad = await nonsense.handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
    method: 'POST',
    headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'hello', locale: 'en' }),
  }), nonsense.env, {});
  assert.equal(bad.status, 503);
  assert.deepEqual(await bad.json(), { error: 'unconfirmed' });
});

test('rate limits chat per client', async () => {
  const { handler, consulted, env } = build();
  const send = (ip) => handler.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
    method: 'POST',
    headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify({ message: 'hello', locale: 'en' }),
  }), env, {});
  for (let i = 0; i < 40; i++) assert.equal((await send('203.0.113.7')).status, 200, String(i));
  const limited = await send('203.0.113.7');
  assert.equal(limited.status, 429);
  assert.deepEqual(await limited.json(), { error: 'try_later' });
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  assert.equal((await send('203.0.113.8')).status, 200);
  assert.equal(consulted.length, 41);
});

test('fails closed when the assets binding is missing or failing', async () => {
  const { handler } = build();
  const missing = await handler.fetch(request('https://trillionaitech.com/'), {}, {});
  assert.equal(missing.status, 503);
  assert.deepEqual(await missing.json(), { error: 'assets_unavailable' });
  assert.equal(missing.headers.get('cache-control'), 'no-store');

  const file = await handler.fetch(request('https://trillionaitech.com/main.dart.js'), {}, {});
  assert.equal(file.status, 503);

  const broken = await handler.fetch(request('https://trillionaitech.com/'), {
    FLAGSHIP_ASSETS: { async fetch() { throw new Error('binding down'); } },
  }, {});
  assert.equal(broken.status, 503);
  assert.deepEqual(await broken.json(), { error: 'unavailable' });

  const absent = await handler.fetch(request('https://trillionaitech.com/main.dart.js'), {
    FLAGSHIP_ASSETS: fakeAssets({}).binding,
  }, {});
  assert.equal(absent.status, 503);
  assert.deepEqual(await absent.json(), { error: 'assets_unavailable' });

  const catalogue = await handler.fetch(request('https://trillionaitech.com/api/v1/catalogue'), {}, {});
  assert.equal(catalogue.status, 200);
});

test('refuses an invalid manifest, catalogue or subject list at construction', () => {
  const legacy = legacySpy().handler;
  const consult = () => ({ reply: 'x', context: 'appforge', action: 'none' });
  const make = (overrides) => () => createFlagshipHandler({
    legacy, manifest: MANIFEST, catalogue: CATALOGUE, subjects: SUBJECTS, consult, ...overrides,
  });

  assert.throws(make({ legacy: undefined }), /legacy handler/);
  assert.throws(make({ consult: undefined }), /consult function/);
  assert.throws(make({ manifest: undefined }), /release manifest/);
  assert.throws(make({ manifest: { ...MANIFEST, domain: 'example.com' } }), /another domain/);
  assert.throws(make({ manifest: { ...MANIFEST, routes: { ...MANIFEST.routes, homepage: '/home' } } }), /homepage/);
  assert.throws(make({ manifest: { ...MANIFEST, routes: { ...MANIFEST.routes, reserved: [] } } }), /index\.html/);
  assert.throws(make({ manifest: { ...MANIFEST, routes: { ...MANIFEST.routes, modules: ['/domain-plan.mjs'] } } }), /browser modules/);
  assert.throws(make({ manifest: { ...MANIFEST, routes: { ...MANIFEST.routes, files: [] } } }), /inventory is empty/);
  assert.throws(make({ manifest: { ...MANIFEST, routes: { ...MANIFEST.routes, files: ['/index.html'] } } }), /not acceptable/);
  assert.throws(make({ manifest: { ...MANIFEST, routes: { ...MANIFEST.routes, files: ['/../secret'] } } }), /not acceptable/);
  assert.throws(make({ catalogue: CATALOGUE.slice(0, 8) }), /nine products/);
  assert.throws(make({ catalogue: [...CATALOGUE.slice(0, 8), ['extra', 'Extra', 'Tagline', 'live']] }), /invalid catalogue row/);
  assert.throws(make({ catalogue: [...CATALOGUE.slice(0, 8), CATALOGUE[0]] }), /duplicate catalogue slug/);
  assert.throws(make({ subjects: { subjects: SUBJECTS.subjects.filter((s) => s !== 'not-sure') } }), /not-sure/);
  assert.throws(make({ subjects: { subjects: SUBJECTS.subjects.filter((s) => s !== 'appforge') } }), /enquiry subject/);
});

const LEGACY_FIXTURE = [
  '// Test fixture standing in for the privately supplied live guard.',
  'const legacy = {',
  '  async fetch() {',
  "    return new Response('legacy', { status: 200, headers: { 'x-legacy': 'yes' } });",
  '  },',
  '};',
  'export default legacy;',
  '',
].join('\n');

test('assembles a Worker module from the real consultant source', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'flagship-serving-'));
  try {
    const manifestPath = join(scratch, 'manifest.json');
    await writeFile(manifestPath, JSON.stringify(MANIFEST), 'utf8');
    const legacyPath = join(scratch, 'legacy-fixture.mjs');
    await writeFile(legacyPath, LEGACY_FIXTURE, 'utf8');
    const out = join(scratch, 'out');
    const script = join(repo, 'platform', 'flagship', 'cloudflare', 'assemble.mjs');
    const assemble = (destination) => run(
      process.execPath,
      [script, '--manifest', manifestPath, '--legacy', legacyPath, '--out', destination],
      { cwd: repo },
    );
    await assemble(out);

    assert.equal(await readFile(join(out, 'cloudflare', 'legacy.mjs'), 'utf8'), LEGACY_FIXTURE);

    const consultant = await readFile(join(out, 'cloudflare', 'consultant.mjs'), 'utf8');
    assert.ok(!consultant.includes('readFileSync'));
    assert.ok(!consultant.includes('node:fs'));
    assert.ok(consultant.includes('export function consult'));
    assert.ok(consultant.includes('trillionos-security'));

    const worker = await import(pathToFileURL(join(out, 'cloudflare', 'worker.mjs')).href);
    const assets = fakeAssets(ASSET_FILES);
    const env = { FLAGSHIP_ASSETS: assets.binding };

    const home = await worker.default.fetch(request('https://trillionaitech.com/'), env, {});
    assert.equal(home.status, 200);
    const shell = await home.text();
    assert.match(shell, /flutter_bootstrap\.js/);
    assert.match(shell, /flutter-first-frame/);
    assert.doesNotMatch(shell, /storefront-entry|#shop/);

    const listing = await worker.default.fetch(request('https://trillionaitech.com/api/v1/catalogue'), env, {});
    const body = await listing.json();
    assert.equal(body.products.length, 9);
    assert.equal(body.checkout, false);
    assert.equal(body.acceptingEnquiries, false);

    const chat = await worker.default.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
      method: 'POST',
      headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'What does AppForge do?', locale: 'en' }),
    }), env, {});
    assert.equal(chat.status, 200);
    const answer = await chat.json();
    assert.equal(answer.context, 'appforge');
    assert.ok(answer.reply.length > 0);
    assert.ok(['book', 'none', 'human'].includes(answer.action));

    const spanish = await worker.default.fetch(request('https://trillionaitech.com/api/v1/consultation/chat', {
      method: 'POST',
      headers: { origin: 'https://trillionaitech.com', 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Que hace AppForge?', locale: 'es' }),
    }), env, {});
    const spanishAnswer = await spanish.json();
    assert.equal(spanishAnswer.context, 'appforge');
    assert.notEqual(spanishAnswer.reply, answer.reply);

    const closed = await worker.default.fetch(request('https://trillionaitech.com/api/v1/consultation/slots'), env, {});
    assert.equal(closed.status, 503);

    const second = join(scratch, 'out2');
    await assemble(second);
    for (const name of ['cloudflare/worker.mjs', 'cloudflare/consultant.mjs', 'assembly-manifest.json']) {
      assert.equal(await readFile(join(out, name), 'utf8'), await readFile(join(second, name), 'utf8'), name);
    }

    await assert.rejects(assemble(out), /existing destination/);
    await assert.rejects(assemble(join(repo, 'tmp-out')), /inside the source repository/);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('assembly requires an explicit --legacy guard and refuses the starter-only file', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'flagship-legacy-'));
  try {
    const manifestPath = join(scratch, 'manifest.json');
    await writeFile(manifestPath, JSON.stringify(MANIFEST), 'utf8');
    const script = join(repo, 'platform', 'flagship', 'cloudflare', 'assemble.mjs');
    const runWith = (args) => run(process.execPath, [script, ...args], { cwd: repo });

    const missing = join(scratch, 'out-missing');
    await assert.rejects(
      runWith(['--manifest', manifestPath, '--out', missing]),
      /a --legacy path is required/,
    );
    await assert.rejects(lstat(missing), { code: 'ENOENT' });

    const empty = join(scratch, 'out-empty');
    await assert.rejects(
      runWith(['--manifest', manifestPath, '--legacy', '--out', empty]),
      /missing value for --legacy/,
    );
    await assert.rejects(lstat(empty), { code: 'ENOENT' });

    const starter = join(scratch, 'out-starter');
    await assert.rejects(
      runWith(['--manifest', manifestPath, '--legacy', join(repo, 'workers', 'course-gate.js'), '--out', starter]),
      /starter-only/,
    );
    await assert.rejects(lstat(starter), { code: 'ENOENT' });

    const absent = join(scratch, 'out-absent');
    await assert.rejects(
      runWith(['--manifest', manifestPath, '--legacy', join(scratch, 'not-there.mjs'), '--out', absent]),
      /ENOENT/,
    );
    await assert.rejects(lstat(absent), { code: 'ENOENT' });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

const orderPath = 'https://trillionaitech.com/api/v1/checkout/sessions';
const planRequest = {slug:'appforge',tier:'Starter',requestId:'74a01bc6-880f-4efb-aeb7-b48601c8ef01'};
const testTicket = 'Z'.repeat(48);
function orderRequest(data = planRequest, options={}) {
  return request(orderPath, {method:'POST',headers:{
    origin:'https://trillionaitech.com','content-type':'application/json',
    cookie:'unrelated=x; __Host-'+data.slug+'-order='+testTicket,
    ...options,
  },body:typeof data === 'string'?data:JSON.stringify(data)});
}
const future = () => String(Date.now()+3600000);
function sessionFor(data, unitAmount) {
  return {...data, unitAmount,currency:'usd',interval:'month',mode:'subscription',live:true,
    status:'open',expiresAt:Date.now()+1800000,
    url:'https://checkout.stripe.com/c/pay/cs_live_syntheticSessionOnly#test'};
}

test('self-service checkout never routes to the old store, an email or an unqualified service',async()=>{
  const {handler,env}=build();
  const submit=(req)=>handler.fetch(req,env,{});
  const closed=await submit(orderRequest());
  assert.equal(closed.status,503);
  assert.equal(closed.headers.get('cache-control'),'no-store');
  assert.equal(closed.headers.get('location'),null);
  assert.deepEqual(await closed.json(),{error:'checkout_closed'});
  assert.equal((await submit(request(orderPath))).status,405);
  assert.equal((await submit(orderRequest(planRequest,{origin:'https://other.invalid'}))).status,403);
  assert.equal((await submit(orderRequest(planRequest,{'sec-fetch-site':'cross-site'}))).status,403);
  let contacts=0;
  env.APPFORGE_CHECKOUT={async fetch(){contacts++; throw Error('unexpected');}};
  env.APPFORGE_RELEASE_UNTIL=future();
  for(const data of [
    {...planRequest,slug:'manager'}, {...planRequest,tier:'Enterprise'}, {...planRequest,tier:'Free'},
    {...planRequest,slug:'marketing',tier:'Enterprise'}, {...planRequest,unitAmount:1},
    {...planRequest,url:'https://example.invalid'}, {...planRequest,requestId:'abc'},
    '{"tier":"Builder",'+JSON.stringify(planRequest).slice(1),
  ]) assert.equal((await submit(orderRequest(data))).status,400);
  assert.equal((await submit(orderRequest(planRequest,{cookie:''}))).status,401);
  assert.equal((await submit(orderRequest(planRequest,{cookie:'__Host-marketing-order='+testTicket}))).status,401);
  env.APPFORGE_RELEASE_UNTIL=String(Date.now()-2000);
  assert.equal((await submit(orderRequest())).status,503);
  assert.equal(contacts,0);
});

test('the six monthly self-service plans require matching product session and Stripe amount',async()=>{
  for(const [slug,tier,cents] of [['appforge','Starter',7900],['appforge','Builder',24900],
    ['appforge','Studio',69900],['marketing','Starter',14900],['marketing','Growth',49900],
    ['marketing','Agency',149900]]) {
    const {handler,env}=build();
    const data={...planRequest,slug,tier};
    const key=slug.toUpperCase();
    env[key+'_RELEASE_UNTIL']=future();
    let forwarded;
    env[key+'_CHECKOUT']={async fetch(req){
      forwarded=[req.url,req.headers.get('authorization'),req.headers.get('cookie'),
        req.headers.get('idempotency-key'),await req.json()];
      return Response.json(sessionFor(data,cents));
    }};
    const res=await handler.fetch(orderRequest(data),env,{});
    assert.equal(res.status,200);
    assert.deepEqual(forwarded,['https://billing.internal/v1/plan-session','Bearer '+testTicket,null,data.requestId,data]);
    assert.deepEqual(await res.json(),{...data,currency:'usd',unitAmount:cents,testMode:false,url:sessionFor(data,cents).url});
  }
});

test('checkout refuses foreign, expired, test, redirected and mismatched provider results',async()=>{
  const {handler,env}=build();
  env.APPFORGE_RELEASE_UNTIL=future();
  for(const patch of [{slug:'marketing'},{tier:'Studio'},{unitAmount:4900},{currency:'nzd'},{live:false},
    {requestId:'other'},{status:'complete'},{mode:'payment'},{interval:'year'},{expiresAt:0},
    {url:'https://checkout.stripe.com.example.invalid/c/pay/cs_live_notReal1'},
    {url:'https://checkout.stripe.com/c/pay/cs_test_notReal1'},{url:'mailto:test@example.invalid'}]) {
    env.APPFORGE_CHECKOUT={fetch:async()=>Response.json({...sessionFor(planRequest,7900),...patch})};
    const result=await handler.fetch(orderRequest(),env,{});
    assert.equal(result.status,503);
    assert.deepEqual(await result.json(),{error:'checkout_closed'});
  }
  env.APPFORGE_CHECKOUT={fetch:async()=>Response.redirect('https://example.invalid')};
  assert.equal((await handler.fetch(orderRequest(),env,{})).status,503);
});
