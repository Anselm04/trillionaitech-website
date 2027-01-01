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
    ['api.ts','calendar.ts','confirmation.ts','consultant.ts','main.ts','package-lock.json','package.json','planner.ts','static.ts']);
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

test('rehearse the apex host against the packaged Flutter site using loopback only', async t => {
  const { domain, planRoutes, prepareApexHomepage } = await import('./domain-plan.mjs');
  const { startDomainRehearsal } = await import('./domain-rehearsal.mjs');
  const root = await mkdtemp(join(tmpdir(), 'flagship-domain-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const dest = join(root, 'preview');
  execFileSync(process.execPath, [join(import.meta.dirname,'package-preview.mjs'),dest], {cwd:root,stdio:'pipe'});
  const web = join(dest,'app/build/web');
  const {website} = await import(pathToFileURL(join(dest,'server/api.ts')).href);
  const entries = await readdir(web,{recursive:true,withFileTypes:true});
  const files = entries.filter(file=>file.isFile()).map(file=>
    join(file.parentPath,file.name).slice(web.length)).filter(path=>path!=='/index.html');
  const source = await readFile(new URL('../app/lib/content.dart',import.meta.url),'utf8');
  const pages = [...source.split('const List<String> appRoutes = <String>[')[1].split('];')[0]
    .matchAll(/'(\/[^']+)'/g)].map(m=>m[1]);
  for (const [type,prefix,count] of [['Product','products',9],['Service','services',8]]) {
    const block = source.split('const List<' + type + '> ')[1].split('];')[0];
    const slugs = [...block.matchAll(/slug: '([^']+)'/g)].map(m=>m[1]);
    assert.equal(slugs.length,count);
    pages.push(...slugs.map(slug=>'/' + prefix + '/' + slug));
  }
  assert.ok(pages.includes('/contact') && pages.includes('/privacy'));
  const owner = planRoutes({pages:pages.flatMap(p=>[p,p+'/']), files});
  const sitemap = await readFile(new URL('../../../sitemap.xml',import.meta.url),'utf8');
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]));
  assert.ok(urls.length >= 56);
  for (const url of urls) {
    assert.equal(url.hostname,domain);
    if (url.pathname !== '/') {
      const key = {host:domain,method:'GET',target:url.pathname+url.search,candidate:true};
      assert.equal(owner(key),'existing',url.pathname);
    }
  }
  for (const path of ['/','/api/v1/catalogue',...files,...pages]) {
    const input = {host:domain,method:'GET',target:path};
    assert.equal(owner({...input,candidate:true}),'candidate',path);
    assert.equal(owner({...input,candidate:false}),'existing',path);
  }
  const html = await readFile(join(web, 'index.html'), 'utf8');
  const shop = await readFile(new URL('../../../index.html', import.meta.url));
  const policy = await readFile(new URL('../../../refunds.html', import.meta.url));
  const { check, selectCandidate, rollback } = await startDomainRehearsal(t, {
    html, pages: pages.flatMap(p => [p, p + '/']), files,
    app: website(undefined, 'https://' + domain, web),
    existing(req, res) {
      const path = req.url.split('?', 1)[0];
      if (path === '/' || path === '/index.html') return res.end(shop);
      if (path === '/refunds.html') return res.end(policy);
      res.writeHead(404).end();
    },
  });
  assert.deepEqual((await check('/?candidate=true')).body, shop);
  selectCandidate();
  const home = await check('/');
  assert.equal(home.status, 200);
  assert.equal(home.body.toString(), prepareApexHomepage(html));
  assert.equal(home.headers['x-robots-tag'], 'noindex, nofollow');
  assert.equal(home.headers['cache-control'], 'no-store');
  assert.equal((await check('/', { method: 'HEAD' })).body.length, 0);
  assert.deepEqual((await check('/?ref=local')).body, home.body);
  assert.deepEqual((await check('/', { host: 'www.' + domain })).body, shop);
  assert.deepEqual((await check('/index.html?ref=buyer')).body, shop);
  assert.deepEqual((await check('/refunds.html')).body, policy);
  for (const name of ['storefront-entry.mjs', 'domain-plan.mjs']) {
    const entry = await check('/' + name);
    assert.equal(entry.status, 200);
    assert.equal(entry.headers['content-type'], 'text/javascript');
    assert.deepEqual(entry.body, await readFile(new URL(name, import.meta.url)));
  }

  const imageURL = new URL(home.body.toString().match(/<meta property="og:image" content="([^"]+)">/)[1]);
  assert.equal(imageURL.href, 'https://' + domain + '/assets/assets/brand/hero.jpg');
  const image = await check(imageURL.pathname, { host: imageURL.host });
  assert.equal(image.status, 200);
  assert.equal(image.headers['content-type'], 'image/jpeg');
  assert.deepEqual(image.body, await readFile(new URL('../app/assets/brand/hero.jpg', import.meta.url)));
  assert.equal((await check(imageURL.pathname, { host: 'www.' + domain })).status, 404);

  const data = JSON.parse((await check('/api/v1/catalogue')).body);
  assert.equal(data.checkout, false);
  assert.equal(data.acceptingEnquiries, false);
  assert.equal((await check('/api/v1/enquiries', { method: 'POST' })).status, 503);
  assert.equal((await check('/api/v1/consultation/slots')).status, 503);
  for (const path of pages) {
    const response = await check(path + '?ref=local');
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.location, '/?ref=local#' + path);
  }

  rollback();
  assert.deepEqual((await check('/')).body, shop);
  assert.deepEqual((await check('/refunds.html')).body, policy);
  for (const path of ['/storefront-entry.mjs', '/domain-plan.mjs', '/contact', imageURL.pathname,
    '/api/v1/catalogue']) {
    assert.equal((await check(path)).status, 404, path);
  }
  assert.equal(await readFile(join(web, 'index.html'), 'utf8'), html);
});

test('a shop bookmark reaches its original section before Flutter loads', async t => {
  const { createServer } = await import('node:http');
  const { prepareApexHomepage } = await import('./domain-plan.mjs');
  const { launchBrowser, enableSemantics, waitForText, isLoopback } = await import('./support.mjs');
  const root = await mkdtemp(join(tmpdir(), 'flagship-bookmarks-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const dest = join(root, 'preview');
  execFileSync(process.execPath, [join(import.meta.dirname,'package-preview.mjs'),dest], {cwd:root,stdio:'pipe'});
  const web = join(dest,'app/build/web');
  const { website } = await import(pathToFileURL(join(dest,'server/api.ts')).href);
  const app = website(undefined, undefined, web);
  const candidate = prepareApexHomepage(await readFile(join(web, 'index.html'), 'utf8'));
  const modules = new Map();
  for (const name of ['domain-plan.mjs','storefront-entry.mjs']) {
    modules.set('/' + name, await readFile(new URL(name, import.meta.url), 'utf8'));
  }
  // Only the repository's actual static markup is needed for :target.
  // Remove resource hints and disable all legacy scripts, forms and downloads.
  const shop = (await readFile(new URL('../../../index.html',import.meta.url),'utf8'))
    .replace(/<link\b[^>]*>/gi,'');
  const server = createServer((req,res) => {
    const path = req.url.split('?')[0];
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    if (req.method !== 'GET') return res.writeHead(405).end();
    if (modules.has(path)) {
      res.setHeader('Content-Type','text/javascript');
      return res.end(modules.get(path));
    }
    if (path === '/' || path === '/index.html') {
      res.setHeader('Content-Type','text/html; charset=utf-8');
      if (path === '/index.html') {
        res.setHeader('Content-Security-Policy',"default-src 'none'; form-action 'none'; base-uri 'none'");
        return res.end(shop);
      }
      return res.end(candidate);
    }
    app.emit('request', req, res);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const context = await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
  const blocked = [];
  await context.route('**/*', route => {
    const request = route.request();
    if (request.method() === 'GET' && isLoopback(request.url(), origin)) return route.continue();
    blocked.push(request.method() + ' ' + new URL(request.url()).origin);
    return route.abort();
  });

  const query = '?ref=saved%20link&item=a%23b';
  for (const id of ['shop','free','learn','about','how','what','top','main']) {
    const page = await context.newPage();
    const requests = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    const before = origin + '/index.html?from=before#about';
    await page.goto(before);
    await page.goto(origin + '/' + query + '#' + id, {waitUntil:'commit'});
    const target = origin + '/index.html' + query + '#' + id;
    await page.waitForURL(url => url.href === target, {timeout:8000});
    assert.equal(await page.locator(':target').getAttribute('id'), id);
    assert.equal(requests.filter(path => path === '/index.html').length, 2);
    assert.ok(requests.includes('/storefront-entry.mjs'));
    assert.ok(!requests.includes('/flutter_bootstrap.js') && !requests.includes('/main.dart.js'));
    await page.goBack();
    assert.equal(page.url(), before);
    assert.equal(await page.locator(':target').getAttribute('id'), 'about');
    await page.close();
  }

  // A saved shop fragment in the current tab changes no path or query.
  // The entry module does not execute again. Keep the previous route for Back.
  {
    const page = await context.newPage();
    const before = origin + '/' + query + '#/about';
    await page.goto(before);
    await enableSemantics(page);
    await waitForText(page, 'A small studio, building practical software');
    assert.equal(page.url(), before);
    const requests = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    await page.evaluate(() => { location.hash = 'shop'; });
    await page.waitForURL(url => url.href === origin + '/index.html' + query + '#shop', {timeout:8000});
    assert.equal(await page.locator(':target').getAttribute('id'), 'shop');
    assert.equal(requests.filter(path => path === '/index.html').length, 1);
    assert.ok(!requests.includes('/storefront-entry.mjs'));
    await page.goBack();
    assert.equal(page.url(), before);
    await enableSemantics(page);
    await waitForText(page, 'A small studio, building practical software');
    await page.close();
  }

  // The similar-looking Flutter route #/about must still boot the real app.
  for (const hash of ['', '#/about', '#/products/appforge', '#/not-a-page']) {
    const page = await context.newPage();
    const requests = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    await page.goto(origin + '/' + hash);
    await enableSemantics(page);
    if (!hash) {
      await waitForText(page, 'Explore the Ecosystem');
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://trillionaitech.com/');
      const image = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
      assert.equal(image.origin, 'https://trillionaitech.com');
      assert.equal(image.pathname, '/assets/assets/brand/hero.jpg');
      // Use the real packaged file on loopback, never the public URL.
      const asset = await fetch(origin + image.pathname, {redirect:'error'});
      assert.equal(asset.status, 200);
      assert.equal(asset.headers.get('content-type'), 'image/jpeg');
      assert.deepEqual([...new Uint8Array(await asset.arrayBuffer()).slice(0,3)], [255,216,255]);
    }
    if (hash === '#/about') await waitForText(page, 'A small studio, building practical software');
    if (hash === '#/products/appforge') await waitForText(page, 'Register interest');
    if (hash === '#/not-a-page') await waitForText(page, 'That page is not here');
    assert.equal(new URL(page.url()).pathname, '/');
    if (hash) assert.equal(new URL(page.url()).hash, hash);
    assert.equal(requests.filter(path => path === '/flutter_bootstrap.js').length, 1);
    assert.ok(requests.includes('/main.dart.js') && !requests.includes('/index.html'));
    await page.close();
  }
  assert.deepEqual(blocked, []);
});
