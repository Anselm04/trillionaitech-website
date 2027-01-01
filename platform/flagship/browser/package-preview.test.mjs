import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('standalone preview serves the compiled site with checkout and intake closed', async t => {
  const root = await mkdtemp(join(tmpdir(), 'flagship-check-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const dest = join(root, 'preview');
  const pack = () => execFileSync(process.execPath,
    [join(import.meta.dirname, 'package-preview.mjs'), dest], {cwd:root, stdio:'pipe'});
  pack();
  assert.throws(pack, 'must refuse an existing directory');
  assert.deepEqual((await readdir(dest)).sort(),
    ['app', 'catalogue.json', 'enquiry-subjects.json', 'server']);
  assert.deepEqual((await readdir(join(dest,'server'))).sort(),
    ['api.ts','main.ts','package-lock.json','package.json','static.ts']);
  const files = await readdir(join(dest,'app'), {recursive:true});
  assert.ok(files.includes('build/web/main.dart.js'));
  for (const name of files) assert.doesNotMatch(name, /(^|\/)\.|\.map$|\.symbols$|\.debug\./i);
  const {website} = await import(pathToFileURL(join(dest,'server/api.ts')).href);
  const app = website(undefined, undefined, join(dest, 'app/build/web'));
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(() => { app.close(); app.closeAllConnections(); });
  const get = (path, options) => fetch('http://127.0.0.1:' + app.address().port + path, options);
  const home = await get('/');
  assert.equal(home.status,200);
  assert.equal(await home.text(),await readFile(new URL('../app/build/web/index.html',import.meta.url),'utf8'));
  const data = await (await get('/api/v1/catalogue')).json();
  assert.equal(data.checkout,false);
  assert.equal(data.acceptingEnquiries,false);
  assert.equal(data.products.length,9);
  for (const path of ['brand/hero.jpg', ...data.products.map(p => 'cards/'+p.slug+'.jpg')]) {
    const image = await get('/assets/assets/'+path);
    assert.equal(image.status,200,path);
    assert.equal(image.headers.get('content-type'),'image/jpeg');
    assert.ok((await image.arrayBuffer()).byteLength > 0);
  }
  assert.equal((await get('/main.dart.js.map')).status,404);
  assert.equal((await get('/server/main.ts')).status,404);
  assert.equal((await get('/api/v1/enquiries',{method:'POST'})).status,503);
});
