import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { website } from './api.ts';

test('preview crawler rules cover links, assets, API replies and errors on GET and HEAD', async (t) => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'website-crawlers-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'index.html'), '<title>Preview</title>');
  await writeFile(join(dir, 'logo.svg'), '<svg/>');
  // A stray build artefact must not change the server's preview policy.
  await writeFile(join(dir, 'robots.txt'), 'User-agent: *\nAllow: /\n');
  let stored = 0;
  const app = website(async () => { stored++; return null; }, undefined, dir);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.close(); app.closeAllConnections(); });
  const address = app.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port;
  const cases: [string, number, string?][] = [
    ['/', 200], ['/index.html', 200], ['/logo.svg', 200],
    ['/robots.txt', 200], ['/robots.txt?check=1', 200],
    ['/products/appforge/', 302, '/#/products/appforge'],
    ['/services/marketing?ref=site%20map', 302, '/?ref=site%20map#/services/marketing'],
    ['/roadmap', 302, '/#/roadmap'],
    ['/products/unknown', 404], ['/sitemap.xml', 404],
    ['/api/v1/catalogue', 200], ['/api/v1/enquiries', 405], ['/api/missing', 404]
  ];
  for (const [path, status, location] of cases) {
    const get = await fetch(base + path, {redirect: 'manual'});
    const head = await fetch(base + path, {method: 'HEAD', redirect: 'manual'});
    assert.equal(get.status, status, path);
    assert.equal(head.status, status, path);
    assert.equal(get.headers.get('location'), location ?? null, path);
    assert.equal(get.headers.get('x-robots-tag'), 'noindex, nofollow', path);
    for (const key of ['x-robots-tag', 'location', 'cache-control', 'content-type', 'etag']) {
      assert.equal(head.headers.get(key), get.headers.get(key), path + ' ' + key);
    }
    assert.equal(await head.text(), '', path);
    const body = await get.text();
    if (path.startsWith('/robots.txt')) {
      assert.equal(body, 'User-agent: *\nDisallow: /\n');
      assert.equal(get.headers.get('content-type'), 'text/plain; charset=utf-8');
      assert.equal(get.headers.get('cache-control'), 'no-store');
    }
    const etag = get.headers.get('etag');
    if (path === '/logo.svg' || path === '/api/v1/catalogue') {
      assert.ok(etag, path);
      for (const method of ['GET', 'HEAD']) {
        const cached = await fetch(base + path, {method, headers: {'if-none-match': etag}});
        assert.equal(cached.status, 304, path);
        assert.equal(cached.headers.get('etag'), etag, path);
        assert.equal(cached.headers.get('x-robots-tag'), 'noindex, nofollow', path);
        assert.equal(await cached.text(), '', path);
      }
    }
  }
  assert.equal(stored, 0);
});

test('the website reuses unchanged assets, refreshes replacements and never caches intake', async (t) => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'website-assets-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'index.html'), '<title>Preview</title>');
  await writeFile(join(dir, 'hero.jpg'), 'image-v1');
  const app = website(undefined, undefined, dir);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.close(); app.closeAllConnections(); });
  const address = app.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port;
  const image = await fetch(base + '/hero.jpg');
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  for (const [ext, type] of Object.entries({JPEG:'jpeg',webp:'webp',avif:'avif'})) {
    await writeFile(join(dir, 'card.' + ext), 'card');
    const card = await fetch(base + '/card.' + ext);
    assert.equal(card.headers.get('content-type'), 'image/' + type);
    await card.text();
  }
  assert.equal(await image.text(), 'image-v1');
  const tag = image.headers.get('etag');
  assert.ok(tag);
  const headers = {'if-none-match': tag};
  const same = await fetch(base + '/hero.jpg', {headers});
  assert.equal(same.status, 304);
  assert.equal(await same.text(), '');
  assert.equal(same.headers.get('etag'), tag);
  assert.match(same.headers.get('x-robots-tag') ?? '', /noindex/);
  await writeFile(join(dir, 'hero.jpg'), 'replacement-image-v2');
  const changed = await fetch(base + '/hero.jpg', {headers});
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get('etag'), tag);
  assert.equal(await changed.text(), 'replacement-image-v2');
  const shell = await fetch(base + '/', {headers});
  assert.equal(shell.headers.get('cache-control'), 'no-store');
  const intake = await fetch(base + '/api/v1/enquiries', {method:'POST', headers});
  assert.equal(intake.status, 503);
  assert.equal(intake.headers.get('cache-control'), 'no-store');
});
