import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { website } from './api.ts';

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
