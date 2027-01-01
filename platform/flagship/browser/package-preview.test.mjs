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

test('rehearse the apex host against the packaged Flutter site using loopback only', async t => {
  const { domain, planRoutes } = await import('./domain-plan.mjs');
  const { request } = await import('node:http');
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
  const server = website(undefined,undefined,web);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  // Host is only an HTTP header. Never resolve the public name, proxy an
  // unknown path, or automatically follow a redirect to another host.
  const check = (target,method='GET') => new Promise((resolve,reject)=>{
    assert.equal(owner({host:domain,method,target,candidate:true}),'candidate',target);
    const req=request({hostname:'127.0.0.1',port:server.address().port,method,
      path:target,headers:{host:domain}},res=>{
      let body='';
      res.setEncoding('utf8');
      res.on('data',chunk=>{body+=chunk;});
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
      res.on('error',reject);
    });
    req.on('error',reject);
    req.end();
  });
  const home=await check('/');
  assert.equal(home.status,200);
  assert.equal(home.body,await readFile(join(web,'index.html'),'utf8'));
  assert.equal(home.headers['x-robots-tag'],'noindex, nofollow');
  const data=JSON.parse((await check('/api/v1/catalogue')).body);
  assert.equal(data.checkout,false);
  assert.equal(data.acceptingEnquiries,false);
  assert.equal((await check('/api/v1/enquiries','POST')).status,503);
  for (const path of pages) {
    const response=await check(path+'?ref=local');
    assert.equal(response.status,302,path);
    assert.equal(response.headers.location,'/?ref=local#'+path);
  }
});
