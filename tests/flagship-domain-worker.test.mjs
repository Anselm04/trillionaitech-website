import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { buffer } from 'node:stream/consumers';
import { website } from '../platform/flagship/server/api.ts';
import { domain } from '../platform/flagship/browser/domain-plan.mjs';
import { startDomainRehearsal } from '../platform/flagship/browser/domain-rehearsal.mjs';
import starter from '../workers/course-gate.js';
import commercial from '../workers/commercial-gate.js';
import { COURSE_PRODUCTS, STARTER_PAGE, STARTER_PAYMENT_LINK } from '../workers/course-products.js';

// Both Worker configurations name the same service. Qualify both repository
// handlers, without assuming which version or bindings serve live customers.
for (const [name, worker, page, paymentLink] of [
  ['starter', starter, STARTER_PAGE, STARTER_PAYMENT_LINK],
  ['commercial', commercial, COURSE_PRODUCTS['offer-pricing'].page,
    COURSE_PRODUCTS['offer-pricing'].paymentLinks[0]],
]) {
  test(name + ' Worker preserves callback, buyer access and rollback over loopback', async t => {
    const kv = new Map([[page, 'Private course fixture']]);
    const env = {
      ACCESS_SIGNING_SECRET: randomUUID(),
      STRIPE_WEBHOOK_SECRET: randomUUID(),
      COURSE_KV: {
        async get(key, options) {
          const value = kv.get(key) ?? null;
          return options?.type === 'json' ? JSON.parse(value) : value;
        },
        async put(key, value) { kv.set(key, value); },
      },
      ORIGIN: { async fetch(request) { return new Response('Old origin ' + request.url); } },
    };
    const html = await readFile(new URL('../platform/flagship/app/web/index.html', import.meta.url), 'utf8');
    const { check, selectCandidate, rollback } = await startDomainRehearsal(t, {
      html, pages: ['/contact'], files: [], app: website(),
      async existing(req, res) {
        // The Worker receives the original bytes and headers. Only the runtime
        // bindings are fixtures. No HTTP request is made to the Request URL.
        const input = new Request('https://' + req.headers.host + req.url, {
          method: req.method, headers: req.headers,
          body: req.method === 'POST' ? await buffer(req) : undefined,
        });
        const response = await worker.fetch(input, env);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
      },
    });

    const origin = 'https://' + domain;
    const oldHome = await check('/');
    assert.equal(oldHome.body.toString(), 'Old origin ' + origin + '/');
    const cookies = [];
    for (const phase of ['before', 'during', 'after']) {
      if (phase === 'during') {
        selectCandidate();
        assert.match((await check('/')).body.toString(), /summary_large_image/);
        assert.equal((await check('/api/v1/enquiries', { method: 'POST' })).status, 503);
        assert.equal((await check('/api/v1/missing')).status, 404);
      }
      if (phase === 'after') {
        rollback();
        assert.deepEqual((await check('/')).body, oldHome.body);
        assert.equal((await check('/api/v1/enquiries', { method: 'POST' })).status, 405);
      }

      assert.equal((await check(page)).status, 401);
      const session = 'cs_test_' + phase;
      // Whitespace is intentional. Parsing and reserialising the callback
      // before it reaches the original handler must fail validation.
      const body = JSON.stringify({
        type: 'checkout.session.completed',
        data: { object: { id: session, payment_status: 'paid', payment_link: paymentLink } },
      }, null, 2) + '\n';
      const time = Math.floor(Date.now() / 1000);
      const signature = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(time + '.' + body).digest('hex');
      const headers = { 'stripe-signature': 't=' + time + ',v1=' + signature, 'content-type': 'application/json' };
      const callback = '/api/stripe-webhook?ref=local';
      const initialSize = kv.size;
      assert.equal((await check(callback, { method: 'POST', headers, body: body.trim() })).status, 400);
      assert.equal(kv.size, initialSize);
      const accepted = await check(callback, { method: 'POST', headers, body });
      assert.equal(accepted.status, 200);
      assert.equal(accepted.headers.location, undefined);
      assert.equal(kv.size, initialSize + 1);

      const landing = await check(page + '?session_id=' + session + '&ref=receipt');
      assert.equal(landing.status, 303);
      assert.equal(landing.headers.location, origin + page + '?ref=receipt');
      const [setCookie] = landing.headers['set-cookie'];
      assert.match(setCookie, /HttpOnly; Secure; SameSite=Lax/);
      cookies.push(setCookie.split(';')[0]);
      for (const cookie of cookies) {
        const course = await check(page, { headers: { cookie } });
        assert.equal(course.status, 200);
        assert.equal(course.body.toString(), kv.get(page));
        assert.match(course.headers['cache-control'], /private, no-store/);
        assert.equal((await check(page, { method: 'HEAD', headers: { cookie } })).body.length, 0);
      }
    }
  });
}
