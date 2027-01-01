import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync,
  realpathSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { calendarEvent } from './calendar.ts';

type Booking = Parameters<typeof calendarEvent>[0];
const team = 'team@example.invalid';
const crlf = '\r\n';
const digest = (parts:string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export function isTestRecipient(email:unknown):email is string {
  return typeof email === 'string' && email.length <= 80 &&
    /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@example\.invalid$/i.test(email) &&
    email.toLowerCase() !== team;
}

function message(to:string, key:string, booking:Booking, event?:string):string {
  const headers = [
    'From: TrillionAI Tech Test <calendar@example.invalid>', 'To: ' + to,
    'Date: ' + new Date().toUTCString().replace('GMT', '+0000'),
    'Message-ID: <' + key + '@example.invalid>',
    'Subject: TEST consultation ' + (event ? 'confirmation' : 'alert') + ' - no real booking',
    'MIME-Version: 1.0', 'Auto-Submitted: auto-generated',
  ];
  const text = [
    'Content-Type: text/plain; charset=us-ascii', 'Content-Transfer-Encoding: 7bit', '',
    'TEST only. No real booking was made.', 'Receipt: ' + booking.receipt,
    'Start: ' + booking.start, 'End: ' + booking.end, '',
  ];
  if (!event) return [...headers, ...text].join(crlf);
  const boundary = 'test-' + key;
  const attachment = Buffer.from(event).toString('base64').match(/.{1,76}/g)!;
  return [
    ...headers, 'Content-Type: multipart/mixed;', ' boundary="' + boundary + '"', '',
    '--' + boundary, ...text, '--' + boundary,
    'Content-Type: text/calendar; charset=utf-8; name="consultation-test.ics"',
    'Content-Disposition: attachment; filename="consultation-test.ics"',
    'Content-Transfer-Encoding: base64', '', ...attachment, '--' + boundary + '--', '',
  ].join(crlf);
}

function privatePath(path:string, directory:boolean, staging?:{root:string; key:string}) {
  const stat = lstatSync(path);
  if ((directory ? !stat.isDirectory() || (stat.mode & 0o700) !== 0o700 : !stat.isFile()) ||
      (stat.mode & 0o077) || (process.getuid && process.getuid() !== stat.uid)) {
    throw Error('unsafe_maildir');
  }
  if (directory || stat.nlink === 1) return;
  // A crash after linkSync but before unlinkSync leaves two names for one
  // complete message. Only remove our own matching temporary hard link.
  if (staging && stat.nlink === 2) {
    const tmp = join(staging.root, 'tmp');
    for (const file of readdirSync(tmp)) {
      if (!file.startsWith(staging.key + '.') ||
          !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(file.slice(staging.key.length + 1))) continue;
      const temp = join(tmp, file);
      const other = lstatSync(temp);
      if (other.isFile() && other.dev === stat.dev && other.ino === stat.ino) {
        unlinkSync(temp);
        return;
      }
    }
  }
  throw Error('unsafe_maildir');
}

function provision(root:string):DatabaseSync {
  if (realpathSync(root) !== root) throw Error('unsafe_maildir');
  privatePath(root, true);
  for (const sub of ['tmp', 'new', 'cur']) {
    const dir = join(root, sub);
    try { mkdirSync(dir, {mode:0o700}); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
    privatePath(dir, true);
  }
  const path = join(root, '.test-delivery.sqlite');
  try { closeSync(openSync(path, 'wx', 0o600)); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
  privatePath(path, false);
  if ((lstatSync(path).mode & 0o600) !== 0o600) throw Error('unsafe_maildir');
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL;');
    db.exec('CREATE TABLE IF NOT EXISTS delivered (receipt TEXT PRIMARY KEY, binding TEXT NOT NULL) STRICT');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/** Validate the configured inbox and create its journal before offering any slots. */
export function prepareTestInbox(root:string):void {
  provision(root).close();
}

function publish(root:string, key:string, content:string) {
  const dest = join(root, 'new', key);
  // A crash can leave an already published message without a journal entry.
  // Check new before cur to cover the normal Maildir read transition.
  if (lstatSync(dest, {throwIfNoEntry:false})) {
    privatePath(dest, false, {root,key});
    return;
  }
  for (const file of readdirSync(join(root, 'cur'))) {
    if (file === key || file.startsWith(key + ':2,')) {
      privatePath(join(root, 'cur', file), false, {root,key});
      return;
    }
  }
  const tmp = join(root, 'tmp', key + '.' + randomUUID());
  const fd = openSync(tmp, 'wx', 0o600);
  try {
    try { writeFileSync(fd, content); fsyncSync(fd); }
    finally { closeSync(fd); }
    linkSync(tmp, dest); // publish complete bytes without replacing another file
  } finally { unlinkSync(tmp); }
  const dir = openSync(join(root, 'new'), 'r');
  try { fsyncSync(dir); } finally { closeSync(dir); }
}

/** A local test inbox only. No transport, credentials or external recipients. */
export function deliverTestConfirmation(mailRoot:string, booking:Booking, email:string):void {
  if (!mailRoot || !isTestRecipient(email)) throw Error('invalid');
  const {id, start, end, receipt} = booking;
  const slot = {id, start, end, receipt};
  const event = calendarEvent(slot);
  const customer = email.toLowerCase(), root = resolve(mailRoot);
  const binding = digest([customer, id, start, end]);
  const db = provision(root);
  try {
    // Serialize publishers across processes and keep the receipt after a
    // Maildir reader moves, renames or deletes the files.
    db.exec('BEGIN IMMEDIATE');
    const prior = db.prepare('SELECT binding FROM delivered WHERE receipt = ?').get(receipt);
    if (prior && prior.binding !== binding) throw Error('conflict');
    if (!prior) {
      for (const to of [customer, team]) {
        const key = digest([receipt, to]).slice(0, 40);
        publish(root, key, message(to, key, slot, to === team ? undefined : event));
      }
      db.prepare('INSERT INTO delivered VALUES (?, ?)').run(receipt, binding);
    }
    db.exec('COMMIT');
  } finally { db.close(); }
}
