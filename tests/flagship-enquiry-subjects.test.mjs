import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { website } from '../platform/flagship/server/api.ts';

const origin = 'http://127.0.0.1:8787';
const receipt = randomUUID();
const catalogueUrl = new URL('../platform/flagship/catalogue.json', import.meta.url);
const subjectsUrl = new URL('../platform/flagship/enquiry-subjects.json', import.meta.url);
const contentUrl = new URL('../platform/flagship/app/lib/content.dart', import.meta.url);

const catalogue = JSON.parse(await readFile(catalogueUrl, 'utf8'));
const contract = JSON.parse(await readFile(subjectsUrl, 'utf8'));
const subjects = contract.subjects;

async function start(t, store = async () => receipt) {
  const s = website(store, origin);
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(() => s.close());
  const url = 'http://127.0.0.1:' + s.address().port + '/api/v1/';
  return {
    get: () => fetch(url + 'catalogue'),
    post: (data = {}) =>
      fetch(url + 'enquiries', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          product: 'appforge',
          requestId: randomUUID(),
          email: 'buyer@example.invalid',
          brief: 'Build a booking system',
          reply: true,
          marketing: false,
          ...data,
        }),
      }),
  };
}

test('enquiry subjects are explicit, unique and cover every catalogue product', () => {
  assert.equal(contract.version, 1);
  assert.equal(new Set(subjects).size, subjects.length, 'subjects must not repeat');
  for (const subject of subjects) {
    assert.match(subject, /^[a-z][a-z0-9-]+$/);
  }
  for (const [slug] of catalogue) {
    assert.ok(subjects.includes(slug), 'catalogue slug missing from subjects: ' + slug);
  }
  assert.ok(subjects.includes('not-sure'), 'the site offers a "not sure yet" option');
  assert.equal(catalogue.length, 9);
});

test('every service the site can commission is an accepted enquiry subject', async () => {
  const source = await readFile(contentUrl, 'utf8');
  const start = source.indexOf('const List<Service> services');
  assert.ok(start > 0, 'services list not found in content.dart');
  const serviceSlugs = [...source.slice(start).matchAll(/^\s*slug: '([a-z0-9-]+)'/gm)].map((m) => m[1]);
  assert.ok(serviceSlugs.length >= 8, 'expected the eight commissionable services');
  const productIds = catalogue.map(([slug]) => slug);
  const serviceIds = serviceSlugs.map(slug => productIds.includes(slug) ? 'service-' + slug : slug);
  for (const id of serviceIds) {
    assert.ok(subjects.includes(id), 'service missing from enquiry subjects: ' + id);
  }
  const intents = [...productIds, ...serviceIds, 'not-sure'];
  assert.equal(new Set(intents).size, intents.length);
  assert.deepEqual([...subjects].sort(), intents.sort());
});

test('the API preserves separate marketing interests without granting marketing consent', async (t) => {
  const stored = [];
  const { post } = await start(t, async lead => {
    stored.push([lead.product, lead.marketing]);
    return randomUUID();
  });
  for (const product of ['marketing', 'service-marketing']) {
    const response = await post({ product });
    assert.equal(response.status, 202, product);
    assert.equal((await response.json()).status, 'recorded');
  }
  assert.deepEqual(stored, [['marketing', false], ['service-marketing', false]]);
});

test('a service enquiry is recorded instead of rejected as an unknown product', async (t) => {
  const { post } = await start(t);
  for (const product of ['website-development', 'game-development', 'security-review', 'not-sure']) {
    const r = await post({ product });
    assert.equal(r.status, 202, product + ' should be accepted');
    assert.deepEqual(await r.json(), { receipt, status: 'recorded' });
  }
});

test('unlisted subjects are still refused before storage', async (t) => {
  let calls = 0;
  const s = website(async () => {
    calls++;
    return receipt;
  }, origin);
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(() => s.close());
  const url = 'http://127.0.0.1:' + s.address().port + '/api/v1/enquiries';
  for (const product of ['unknown', 'website', 'APPFORGE', 'not_sure', '']) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        product,
        requestId: randomUUID(),
        email: 'buyer@example.invalid',
        brief: 'Build a booking system',
        reply: true,
        marketing: false,
      }),
    });
    assert.equal(r.status, 422, product + ' must be refused');
  }
  assert.equal(calls, 0, 'nothing unlisted reaches storage');
});

test('the catalogue still advertises exactly nine products with honest stages', async (t) => {
  const { get } = await start(t);
  const body = await (await get()).json();
  assert.equal(body.version, 1);
  assert.equal(body.checkout, false);
  assert.equal(body.products.length, 9);
  assert.deepEqual(
    body.products.filter((p) => p.stage === 'planned').map((p) => p.slug),
    ['trillionengine', 'education'],
  );
  assert.deepEqual(body.enquirySubjects, subjects);
});
