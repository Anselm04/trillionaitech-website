import { test } from 'node:test';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { website } from '../platform/flagship/server/api.ts';

test('direct public links resolve to their Flutter hash route and preserve query strings', async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'flagship-links-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'index.html'), 'Flutter entry');
  const app = website(undefined, undefined, root);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  const origin = 'http://127.0.0.1:' + app.address().port;
  const source = await readFile(new URL('../platform/flagship/app/lib/content.dart', import.meta.url), 'utf8');
  const pages = source.split('const List<String> appRoutes = <String>[')[1].split('];')[0];
  const routes = [...pages.matchAll(/'(\/[^']+)'/g)].map(m => m[1]);
  for (const [type, prefix, count] of [['Product','products',9], ['Service','services',8]]) {
    const block = source.split('const List<' + type + '> ')[1].split('];')[0];
    const items = [...block.matchAll(/slug: '([^']+)'/g)];
    assert.equal(items.length, count);
    routes.push(...items.map(m => '/' + prefix + '/' + m[1]));
  }
  assert.ok(routes.includes('/contact'));
  for (const route of routes) {
    for (const suffix of ['', '/?ref=trial%20run', '?ref=news%23archive&lang=es']) {
      const url = new URL(route + suffix, origin);
      const response = await fetch(url, { redirect: 'manual' });
      assert.ok([302,307,308].includes(response.status), route + ' status ' + response.status);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow', route);
      const target = new URL(response.headers.get('location'), url);
      assert.equal(target.href, origin + '/' + url.search + '#' + route);
      assert.equal(await (await fetch(target)).text(), 'Flutter entry');
    }
  }
  for (const route of [
    '/products/unknown', '/services/appforge', '/services/not-sure',
    '/missing.js', '/api/v1/unknown', '/contact/more',
    '/ai-and-automation/more', '/custom-development.js',
    '/security-and-trust-extra', '/roadmap/next?ref=trial',
  ]) {
    const response = await fetch(origin + route, { redirect: 'manual' });
    assert.equal(response.status, 404, route);
    assert.equal(response.headers.has('location'), false, route);
  }
});
