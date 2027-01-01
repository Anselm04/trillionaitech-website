import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { Worker } from 'node:worker_threads';
import { ConsultationCalendar, calendarEvent } from './calendar.ts';

const slot = {id:'test-1', start:'2099-05-08T12:00:00.000Z', end:'2099-05-08T12:30:00.000Z'};
const next = {id:'test-2', start:slot.end, end:'2099-05-08T13:00:00.000Z'};
const request = () => ({
  slotId:slot.id, requestId:randomUUID(), name:'  Test Visitor  ',
  email:'  QA@Example.invalid  ', consent:true as const,
});

function fixture(t:TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'consultation-test-'));
  const path = join(dir, 'calendar.sqlite');
  const calendar = new ConsultationCalendar(path);
  t.after(() => {
    calendar.close();
    rmSync(dir, {recursive:true, force:true});
  });
  return {calendar, path};
}

test('only unbooked future UTC slots are public, ordered and disjoint', t => {
  const {calendar} = fixture(t);
  calendar.addSlot(next);
  calendar.addSlot(slot);
  calendar.addSlot({...slot, start:'2099-05-08T12:00:00Z'});
  calendar.addSlot({id:'past', start:'2000-01-01T12:00:00Z', end:'2000-01-01T13:00:00Z'});
  assert.throws(() => calendar.book({...request(), slotId:'past'}), {message:'unavailable'});
  assert.throws(() => calendar.book({...request(), slotId:'unknown'}), {message:'unavailable'});
  for (const bad of [
    {...slot, id:'alias'}, {...next, id:slot.id},
    {...next, id:'middle', start:'2099-05-08T12:15:00Z'},
    {...slot, id:'both', end:next.end},
  ]) assert.throws(() => calendar.addSlot(bad), {message:'conflict'});
  for (const bad of [
    {...slot, id:'../../bad'}, {...slot, start:slot.end}, {...slot, start:'2099-02-30T12:15:00Z'},
    {...slot, start:'2099-05-08T12:00:00+00:00'}, {...slot, start:next.end},
  ]) assert.throws(() => calendar.addSlot(bad), {message:'invalid'});
  assert.deepEqual(calendar.slots(), [slot, next]);
  calendar.book(request());
  assert.deepEqual(calendar.slots(), [next]);
});

test('replay survives a restart and the private file stores normalized details', t => {
  const {calendar, path} = fixture(t);
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600);
  const payload = request();
  const writer = new ConsultationCalendar(path);
  writer.addSlot(slot);
  writer.addSlot(next);
  const result = writer.book(payload);
  writer.close();
  assert.deepEqual(result, {...slot, receipt:result.receipt});
  assert.match(result.receipt, /^[0-9a-f-]{36}$/);
  const reopened = new ConsultationCalendar(path);
  try {
    reopened.addSlot(slot);
    assert.deepEqual(reopened.book(payload), result);
    assert.deepEqual(calendar.book(payload), result);
    for (const change of [{slotId:next.id}, {name:'Changed'}, {email:'other@example.invalid'},
      {name:payload.name.trim()}]) {
      assert.throws(() => reopened.book({...payload, ...change}), {message:'conflict'});
    }
    assert.throws(() => reopened.book(request()), {message:'unavailable'});
    assert.deepEqual(calendar.slots(), [next]);
  } finally { reopened.close(); }
  const db = new DatabaseSync(path, {readOnly:true});
  try {
    const stored = db.prepare('SELECT email, name, consent_at FROM consultations WHERE id = ?').get(slot.id);
    assert.equal(stored?.email, 'qa@example.invalid');
    assert.equal(stored?.name, 'Test Visitor');
    assert.ok(stored?.consent_at);
  } finally { db.close(); }
});

test('malformed data or missing explicit consent never reserves a slot', t => {
  const {calendar} = fixture(t);
  calendar.addSlot(slot);
  for (const change of [
    {consent:false}, {consent:'true'}, {consent:undefined}, {extra:true}, {name:'  '},
    {name:'x'.repeat(81)}, {email:'invalid'}, {email:'qa@example.invalid\n'}, {name:'a\0b'},
    {requestId:'00000000-0000-1000-8000-000000000000'}, {slotId:'bad id'},
  ]) {
    const bad = {...request(), ...change} as ReturnType<typeof request>;
    assert.throws(() => calendar.book(bad), {message:'invalid'});
  }
  assert.deepEqual(calendar.slots(), [slot]);
});

test('independent workers racing for one opening produce exactly one durable booking', async t => {
  const {calendar, path} = fixture(t);
  calendar.addSlot(slot);
  const inputs = [request(), request()];
  const workers = inputs.map(input => new Worker(`
    const {parentPort, workerData} = require('node:worker_threads');
    import(workerData.url).then(({ConsultationCalendar}) => {
      const calendar = new ConsultationCalendar(workerData.path);
      parentPort.once('message', () => {
        try { parentPort.postMessage(calendar.book(workerData.input)); }
        catch (error) { parentPort.postMessage(error.message); }
        finally { calendar.close(); }
      });
      parentPort.postMessage('ready');
    });
  `, {eval:true, workerData:{path, input, url:new URL('./calendar.ts', import.meta.url).href}}));
  try {
    await Promise.all(workers.map(worker => once(worker, 'message')));
    const results = Promise.all(workers.map(worker => once(worker, 'message')));
    for (const worker of workers) worker.postMessage('book');
    const replies = (await results).map(([response]) => response);
    assert.equal(replies.filter(result => result === 'unavailable').length, 1);
    const winner = replies.findIndex(result => result.receipt);
    assert.ok(winner >= 0);
    assert.deepEqual(calendar.book(inputs[winner]!), replies[winner]);
    assert.deepEqual(calendar.slots(), []);
  } finally { await Promise.all(workers.map(worker => worker.terminate())); }
});

test('receipt ICS is private UTC test data with CRLF lines and no visitor details', t => {
  const {calendar} = fixture(t);
  calendar.addSlot(slot);
  const booking = calendar.book(request());
  const ics = calendarEvent(booking);
  const lines = ics.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.ok(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  assert.ok(lines.every(line => Buffer.byteLength(line) <= 75));
  assert.ok(lines.includes('UID:urn:uuid:' + booking.receipt));
  assert.ok(lines.includes('DTSTART:20990508T120000Z'));
  assert.ok(lines.includes('DTEND:20990508T123000Z'));
  assert.match(ics, /DTSTAMP:\d{8}T\d{6}Z\r\n/);
  assert.match(ics, /SUMMARY:.*\(test\).*no real appointment/);
  assert.doesNotMatch(ics, /Visitor|example\.invalid|ATTENDEE|ORGANIZER/i);
  for (const field of ['start', 'end', 'receipt', 'id'] as const) {
    assert.throws(() => calendarEvent({...booking, [field]:booking[field] + '\r\nATTENDEE:x'}),
      {message:'invalid'});
  }
});
