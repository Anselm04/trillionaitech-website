import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync,
  realpathSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { calendarEvent, type ConsultationCalendar } from './calendar.ts';

type Booking = Parameters<typeof calendarEvent>[0];
const team = 'team@example.invalid';
const crlf = '\r\n';
const digest = (parts:string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export function isTestRecipient(email:unknown):email is string {
  return typeof email === 'string' && email.length <= 80 &&
    /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@example\.invalid$/i.test(email) &&
    email.toLowerCase() !== team;
}

function message(to:string, key:string, booking:Booking, createdAt:string, event?:string):string {
  const headers = [
    'From: TrillionAI Tech Test <calendar@example.invalid>', 'To: ' + to,
    'Date: ' + new Date(createdAt).toUTCString().replace('GMT', '+0000'),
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

function publish(root:string, key:string, content:string, alreadyPublished=false) {
  const dest = join(root, 'new', key);
  // Scan new before cur so a reader moving the message can only cause
  // a safe retry. A missing journal requires a unique, byte-exact match.
  const fresh = lstatSync(dest, {throwIfNoEntry:false});
  const seen = readdirSync(join(root, 'cur')).filter(file => file === key || file.startsWith(key + ':2,'));
  if (seen.length > 1 || (fresh && seen.length)) throw Error('unconfirmed');
  if (fresh || seen.length) {
    const path = fresh ? dest : join(root, 'cur', seen[0]!);
    privatePath(path, false, {root,key});
    const expected = Buffer.from(content);
    if (lstatSync(path).size !== expected.length || !readFileSync(path).equals(expected))
      throw Error('unconfirmed');
    return;
  }
  // A reader can remove journalled mail. Verify any retained copy above,
  // including interrupted staging links, but never recreate a consumed one.
  if (alreadyPublished) return;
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
export function deliverTestConfirmation(mailRoot:string, booking:Booking, email:string, createdAt?:string):void {
  if (!mailRoot || !isTestRecipient(email)) throw Error('invalid');
  const {id, start, end, receipt} = booking;
  const slot = {id, start, end, receipt};
  calendarEvent(slot, createdAt);
  const customer = email.toLowerCase(), root = resolve(mailRoot);
  const binding = digest([customer, id, start, end]);
  const db = provision(root);
  try {
    // Commit the destination and render time before either file is visible.
    // A crash can roll back the delivery marker but never this first claim.
    db.exec('CREATE TABLE IF NOT EXISTS prepared (receipt TEXT PRIMARY KEY, binding TEXT NOT NULL, stamp TEXT NOT NULL) STRICT');
    db.exec('CREATE TABLE IF NOT EXISTS customer_published (receipt TEXT PRIMARY KEY, binding TEXT NOT NULL, stamp TEXT NOT NULL) STRICT');
    db.prepare(`INSERT OR IGNORE INTO prepared SELECT ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM delivered WHERE receipt=?)`)
      .run(receipt, binding, createdAt ?? new Date().toISOString(), receipt);

    // An inbox reader may consume the customer message while the team inbox
    // is unavailable. Commit its own marker first and check both markers
    // under the lock each time, since another publisher may finish the pair.
    for (const to of [customer, team]) {
      db.exec('BEGIN IMMEDIATE');
      const prior = db.prepare('SELECT binding FROM delivered WHERE receipt = ?').get(receipt);
      const intent = db.prepare('SELECT binding, stamp FROM prepared WHERE receipt = ?').get(receipt);
      if ((prior && prior.binding !== binding) || (intent && (intent.binding !== binding ||
          (createdAt !== undefined && intent.stamp !== createdAt)))) throw Error('conflict');
      if (prior) {
        db.exec('COMMIT');
        return;
      }
      if (!intent) throw Error('unconfirmed');
      const stamp = String(intent.stamp);
      const first = db.prepare('SELECT binding, stamp FROM customer_published WHERE receipt = ?').get(receipt);
      if (first && (first.binding !== binding || first.stamp !== stamp)) throw Error('conflict');
      const key = digest([receipt, to]).slice(0, 40);
      if (to === team) {
        if (!first) throw Error('unconfirmed');
        publish(root, key, message(to, key, slot, stamp));
        db.prepare('INSERT INTO delivered VALUES (?, ?)').run(receipt, binding);
        db.prepare('DELETE FROM customer_published WHERE receipt = ?').run(receipt);
      } else {
        publish(root, key, message(to, key, slot, stamp, calendarEvent(slot, stamp)), !!first);
        if (!first) db.prepare('INSERT INTO customer_published VALUES (?, ?, ?)').run(receipt, binding, stamp);
      }
      db.exec('COMMIT');
    }
  } finally { db.close(); }
}

// Re-read only the consented calendar row. Retrying never takes an address,
// event time or destination from a new chat message or a visitor's request.
export function saveConfirmation(calendar:ConsultationCalendar, root:string, receipt:string) {
  const notice=calendar.confirmation(receipt,root);
  if (!notice) return undefined;
  if (!notice.saved) {
    deliverTestConfirmation(root,notice,notice.email,notice.consent_at);
    calendar.recordMailAttempt(receipt,true);
  }
  return notice.consent_at;
}

export function recoverConfirmations(calendar:ConsultationCalendar, root:string) {
  let saved=0, failed=0;
  for (const receipt of calendar.pendingMail(root)) {
    try {
      if (saveConfirmation(calendar,root,receipt)) saved++;
    } catch {
      calendar.recordMailAttempt(receipt,false);
      failed++;
    }
  }
  return {saved,failed};
}
