import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  chmodSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync,
  realpathSync, statSync, symlinkSync, unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { Worker } from 'node:worker_threads';
import { deliverTestConfirmation } from './confirmation.ts';

const booking = {
  id:'private-test-id', receipt:randomUUID(),
  start:'2099-05-08T12:00:00.000Z', end:'2099-05-08T12:30:00.000Z',
};
const email = 'visitor+test@example.invalid';
function inbox(t:TestContext) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'test-mail-')));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  return root;
}

// Parse the actual RFC headers and multipart bytes without using the renderer.
function parse(source:string) {
  assert.doesNotMatch(source, /(?<!\r)\n|\r(?!\n)/);
  const split = source.indexOf('\r\n\r\n');
  assert.ok(split > 0);
  const headers = new Map<string,string>();
  for (const line of source.slice(0, split).replace(/\r\n[ \t]+/g, ' ').split('\r\n')) {
    const index = line.indexOf(':');
    assert.ok(index > 0);
    const key = line.slice(0, index).toLowerCase();
    assert.ok(!headers.has(key));
    headers.set(key, line.slice(index + 1).trim());
  }
  return {headers, body:source.slice(split + 4)};
}

test('private Maildir receives exactly one synthetic ICS and one minimal internal alert', t => {
  const root = inbox(t);
  deliverTestConfirmation(root, booking, email);
  for (const sub of ['tmp', 'cur', 'new']) {
    assert.equal(statSync(join(root, sub)).mode & 0o777, 0o700);
  }
  assert.deepEqual(readdirSync(join(root, 'tmp')), []);
  const files = readdirSync(join(root, 'new'));
  assert.equal(files.length, 2);
  const recipients = new Set<string>(), ids = new Set<string>();
  for (const file of files) {
    const path = join(root, 'new', file);
    assert.equal(statSync(path).mode & 0o777, 0o600);
    const source = readFileSync(path, 'utf8');
    const {headers, body} = parse(source);
    const to = headers.get('to')!, messageId = headers.get('message-id')!;
    assert.match(messageId, /^<[a-z0-9]+@example\.invalid>$/);
    assert.ok(Number.isFinite(Date.parse(headers.get('date')!)));
    assert.equal(headers.get('mime-version'), '1.0');
    assert.match(headers.get('subject')!, /TEST.*no real booking/);
    assert.ok(!headers.has('cc') && !headers.has('bcc'));
    for (const field of [booking.receipt, booking.start, booking.end]) assert.ok(body.includes(field));
    recipients.add(to);
    ids.add(messageId);
    if (to === email) {
      const type = headers.get('content-type')!;
      assert.match(type, /^multipart\/mixed;/);
      const boundary = /boundary="([^"]+)"/.exec(type)![1]!;
      const parts = body.split('--' + boundary);
      assert.equal(parts.length, 4);
      assert.equal(parts[3], '--\r\n');
      assert.match(parse(parts[1]!.slice(2)).body, /No real booking/);
      const attachment = parse(parts[2]!.slice(2));
      assert.match(attachment.headers.get('content-type')!, /^text\/calendar;/);
      assert.match(attachment.headers.get('content-disposition')!, /attachment; filename=".*\.ics"/);
      assert.equal(attachment.headers.get('content-transfer-encoding'), 'base64');
      const event = Buffer.from(attachment.body, 'base64').toString('utf8');
      assert.ok(event.startsWith('BEGIN:VCALENDAR\r\n') && event.endsWith('END:VCALENDAR\r\n'));
      assert.ok(event.includes('UID:urn:uuid:' + booking.receipt));
      assert.match(event, /DTSTART:20990508T120000Z\r\nDTEND:20990508T123000Z/);
      assert.match(event, /\(test\).*no real appointment/);
    } else {
      assert.equal(to, 'team@example.invalid');
      assert.match(headers.get('content-type')!, /^text\/plain;/);
      assert.doesNotMatch(source, /visitor|private-test-id|text\/calendar|attachment/i);
    }
  }
  assert.equal(ids.size, 2);
  assert.deepEqual(recipients, new Set([email, 'team@example.invalid']));
});

test('read, moved and removed messages stay delivered and a receipt cannot change recipients', t => {
  const root = inbox(t);
  deliverTestConfirmation(root, booking, email);
  for (const file of readdirSync(join(root, 'new'))) {
    renameSync(join(root, 'new', file), join(root, 'cur', file + ':2,S'));
  }
  deliverTestConfirmation(root, booking, email.toUpperCase());
  assert.deepEqual(readdirSync(join(root, 'new')), []);
  const files = readdirSync(join(root, 'cur'));
  assert.equal(files.length, 2);
  unlinkSync(join(root, 'cur', files[0]!));
  deliverTestConfirmation(root, booking, email);
  assert.throws(() => deliverTestConfirmation(root, booking, 'other@example.invalid'), /conflict/);
  assert.deepEqual(readdirSync(join(root, 'new')), []);
  deliverTestConfirmation(root, {...booking, receipt:randomUUID()}, email);
  assert.equal(readdirSync(join(root, 'new')).length, 2);
});

test('reject other destinations, injected fields and unsafe storage before delivery', t => {
  const root = inbox(t);
  for (const bad of [
    'other@not-example.invalid', 'qa@sub.example.invalid', 'qa@example.invalid.test',
    'team@example.invalid', 'a@example.invalid,b@example.invalid', 'a\r\nBcc:b@example.invalid',
    'q..a@example.invalid', 'a'.repeat(65) + '@example.invalid',
  ]) assert.throws(() => deliverTestConfirmation(root, booking, bad), /invalid/);
  assert.throws(() => deliverTestConfirmation(root, {...booking, start:booking.start + '\r\nBcc:x'}, email));
  assert.deepEqual(readdirSync(root), []);
  chmodSync(root, 0o755);
  assert.throws(() => deliverTestConfirmation(root, booking, email), /unsafe_maildir/);
  chmodSync(root, 0o700);
  const other = inbox(t);
  symlinkSync(other, join(root, 'new'));
  assert.throws(() => deliverTestConfirmation(root, booking, email), /unsafe_maildir/);
  assert.deepEqual(readdirSync(other), []);
});

test('concurrent publishers leave one pair and stable identifiers across inboxes', async t => {
  const root = inbox(t);
  const workers = Array.from({length:3}, () => new Worker(`
    const {parentPort, workerData} = require('node:worker_threads');
    import(workerData.url).then(({deliverTestConfirmation}) => {
      parentPort.once('message', () => {
        deliverTestConfirmation(workerData.root, workerData.booking, workerData.email);
        parentPort.postMessage('done');
      });
      parentPort.postMessage('ready');
    });
  `, {eval:true, workerData:{root, booking, email, url:new URL('./confirmation.ts', import.meta.url).href}}));
  try {
    await Promise.all(workers.map(worker => once(worker, 'message')));
    const complete = Promise.all(workers.map(worker => once(worker, 'message')));
    for (const worker of workers) worker.postMessage('publish');
    await complete;
  } finally { await Promise.all(workers.map(worker => worker.terminate())); }
  const ids = (dir:string) => readdirSync(join(dir, 'new')).map(file =>
    parse(readFileSync(join(dir, 'new', file), 'utf8')).headers.get('message-id')).sort();
  const other = inbox(t);
  deliverTestConfirmation(other, booking, email);
  assert.equal(ids(root).length, 2);
  assert.deepEqual(ids(root), ids(other));
  assert.deepEqual(readdirSync(join(root, 'tmp')), []);
});
