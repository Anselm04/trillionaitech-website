import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { domain, planRoutes, previousBookmark } from '../platform/flagship/browser/domain-plan.mjs';

const owner = planRoutes({pages:['/contact','/privacy'], files:['/assets/assets/cards/manager.jpg']});
const choose = (target, opts) => owner({host:domain, method:'GET', target, candidate:true, ...opts});

test('the domain defaults to the existing site and rollback covers every request', () => {
  for (const target of ['/', '/contact', '/api/v1/enquiries', '/api/v1/catalogue']) {
    assert.equal(owner({host:domain,method:'GET',target}), 'existing');
    for (const candidate of [false, null, 'true', 'false', '0', 1]) {
      for (const method of ['GET', 'POST']) {
        assert.equal(choose(target,{candidate,method}), 'existing');
      }
    }
    assert.equal(choose(target,{host:'unrelated.invalid'}), 'existing');
    assert.equal(choose(target,{host:'www.' + domain}), 'existing');
  }
  assert.equal(choose('/?utm_source=check'), 'candidate');
  assert.equal(choose('/contact',{method:'HEAD'}), 'candidate');
  assert.equal(choose('/privacy'), 'candidate');
  assert.equal(choose('/contact',{method:'POST'}), 'existing');
  assert.equal(choose('/api/v1/enquiries',{method:'POST'}), 'candidate');
  assert.equal(choose('/api/v1/missing'), 'reject');
});

test('the published sitemap and customer routes stay with the existing handler', async () => {
  const sitemap = await readFile(new URL('../sitemap.xml',import.meta.url),'utf8');
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]));
  assert.ok(urls.length >= 56);
  assert.equal(urls.filter(u=>u.pathname==='/').length,1);
  for (const url of urls) {
    assert.equal(url.hostname,domain);
    assert.equal(choose(url.pathname),url.pathname==='/' ? 'candidate' : 'existing',url.pathname);
  }
  for (const path of ['/index.html','/privacy.html','/terms.html','/refunds.html','/affiliate-disclosure.html',
    '/assets/mark.svg','/assets/course-starter/lesson.css','/courses/example','/downloads/example',
    '/ai-business-starter-kit.html','/sitemap.xml','/robots.txt','/api/stripe-webhook','/learn/article','/free/checklist']) {
    for (const method of ['GET','HEAD','POST']) {
      assert.equal(choose(path+'?ref=check',{method}), 'existing',path);
    }
    assert.throws(()=>planRoutes({pages:[],files:[path]}), /reserved/);
  }
});

test('old storefront anchors can be preserved without treating new hash routes as store links', () => {
  for (const hash of ['#shop','#free','#learn','#about','#what','#how','#top','#main']) {
    assert.equal(previousBookmark('/',hash),'/index.html'+hash);
    assert.equal(previousBookmark('/',hash,'?ref=one%20two'),'/index.html?ref=one%20two'+hash);
  }
  for (const hash of ['#/products/appforge','#/about','#/contact','#unknown','']) {
    assert.equal(previousBookmark('/',hash),null);
  }
  assert.equal(previousBookmark('/index.html','#shop'),null);
});

test('the previous purchase contact and policy match the existing storefront', async () => {
  const shop = await readFile(new URL('../index.html',import.meta.url),'utf8');
  const content = await readFile(new URL('../platform/flagship/app/lib/content.dart', import.meta.url),'utf8');
  const address = content.match(/const String purchaseSupportEmail = '([^']+)'/)[1];
  const policy = new URL(content.match(/const String refundPolicyUrl = '([^']+)'/)[1]);
  assert.equal(address, 'support@trillionaitech.com');
  assert.ok(shop.includes('href="mailto:' + address + '"'));
  assert.equal(policy.href, 'https://' + domain + '/refunds.html');
  assert.ok(shop.includes('href="' + policy.pathname.slice(1) + '"'));
  assert.equal(choose(policy.pathname), 'existing');
  assert.equal(choose(policy.pathname, {candidate:false}), 'existing');
});

test('the packaged file list cannot register extra API handlers or the shop itself', () => {
  for (const path of ['/api','/api/v1/extra','/api/v1/catalogue','/api/v1/enquiries','/index.html']) {
    assert.throws(()=>planRoutes({pages:[],files:[path]}), /reserved/);
    assert.throws(()=>planRoutes({pages:[path],files:[]}), /reserved/);
  }
});

test('the candidate chooses one entry point before loading Flutter and recognises real storefront sections', async () => {
  const { withStorefrontBookmarks } = await import('../platform/flagship/browser/domain-plan.mjs');
  const shop = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const html = await readFile(new URL('../platform/flagship/app/web/index.html', import.meta.url), 'utf8');
  const modified = withStorefrontBookmarks(html);
  assert.doesNotMatch(modified, /flutter_bootstrap\.js/);
  assert.equal(modified.match(/src="\/storefront-entry\.mjs"/g)?.length, 1);
  assert.match(modified, /noindex,nofollow/);
  assert.throws(() => withStorefrontBookmarks(modified), /single Flutter bootstrap/);
  assert.throws(() => withStorefrontBookmarks(html + html), /single Flutter bootstrap/);
  for (const id of ['main','top','shop','free','learn','about','how','what']) {
    assert.equal(shop.split('id="' + id + '"').length, 2, id);
  }
});

test('homepage sharing metadata belongs only to the apex rehearsal, with no change to the crawler block', async () => {
  const { prepareApexHomepage } = await import('../platform/flagship/browser/domain-plan.mjs');
  const html = await readFile(new URL('../platform/flagship/app/web/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /canonical|og:|twitter:/);
  const candidate = prepareApexHomepage(html);
  assert.match(candidate, /<meta name="robots" content="noindex,nofollow">/);
  assert.ok(candidate.includes('<link rel="canonical" href="https://trillionaitech.com/">'));
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const description = html.match(/<meta name="description" content="([^"]+)">/)[1];
  for (const [field, value] of Object.entries({
    title, description, url:'https://trillionaitech.com/', type:'website',
    image:'https://trillionaitech.com/assets/assets/brand/hero.jpg',
  })) {
    assert.ok(candidate.includes('<meta property="og:' + field + '" content="' + value + '">'), field);
  }
  assert.ok(candidate.includes('<meta name="twitter:card" content="summary_large_image">'));
  for (const path of ['/storefront-entry.mjs','/domain-plan.mjs']) {
    assert.equal(choose(path),'candidate');
    assert.equal(choose(path,{candidate:false}),'existing');
    assert.throws(()=>planRoutes({pages:[],files:[path]}));
  }
  assert.throws(() => prepareApexHomepage(candidate));
  assert.throws(() => prepareApexHomepage(html.replace('noindex,nofollow','index,follow')));
  assert.throws(() => prepareApexHomepage(html.replace('<title>','<title>Second</title><title>')));
});
