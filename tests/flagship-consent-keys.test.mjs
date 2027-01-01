import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { website } from '../platform/flagship/server/api.ts';

const origin = 'http://127.0.0.1:8787';
const lead = {
  requestId: randomUUID(), product: 'website-development',
  email: 'consent@example.invalid', brief: 'A fictional booking site',
  reply: true, marketing: false,
};

async function intake(t) {
  const stored = [];
  const server = website(async entry => {
    stored.push(entry);
    return randomUUID();
  }, origin);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/enquiries';
  const post = body => fetch(url, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body,
  });
  return { post, stored };
}

// Send raw JSON because a JavaScript object cannot represent duplicate keys.
for (const [name, escaped] of [['marketing', 'mark\\u0065ting'], ['reply', '\\u0072eply']]) {
  test('duplicate ' + name + ' cannot override consent in either order', async t => {
    const { post, stored } = await intake(t);
    const fields = { ...lead };
    delete fields[name];
    for (const [first, last, value] of [
      [name, name, false], [name, name, true],
      [name, escaped, false], [escaped, name, true],
    ]) {
      const raw = '{"' + first + '":' + value + ',\n' +
        JSON.stringify(fields).slice(1, -1) + ',\t"' + last + '" : ' + !value + '}';
      const response = await post(raw);
      assert.equal(response.status, 422);
      assert.deepEqual(await response.json(), { error: 'invalid_enquiry' });
    }
    assert.equal(stored.length, 0);
  });
}

test('identical duplicates and repeated non-consent fields never reach storage', async t => {
  const { post, stored } = await intake(t);
  for (const extra of ['"marketing":false', '"reply":true', '"br\\u0069ef":"Another brief"', '"email":null']) {
    const response = await post('{' + extra + ',' + JSON.stringify(lead).slice(1));
    assert.equal(response.status, 422);
  }
  assert.equal(stored.length, 0);
});

test('valid escaped keys and quoted JSON-like prose retain their exact values', async t => {
  const { post, stored } = await intake(t);
  const entry = {
    ...lead, marketing: true,
    brief: 'Menú: {"reply":false, "marketing":true}\r\n\tQuote: \\"yes\\". Path: C:\\work\\',
  };
  const raw = JSON.stringify(entry, null, '\t')
    .replace('"marketing": true', '"mark\\u0065ting" \r\n : true')
    .replace('"reply": true', '"\\u0072eply": true');
  assert.equal((await post(raw)).status, 202);
  assert.deepEqual(stored, [entry]);
});

test('malformed JSON still returns the existing body error', async t => {
  const { post, stored } = await intake(t);
  const response = await post(JSON.stringify(lead).slice(0, -1));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'invalid_body' });
  assert.equal(stored.length, 0);
});
