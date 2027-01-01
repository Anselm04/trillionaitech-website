import { createHash, randomUUID } from 'node:crypto';
import { closeSync, lstatSync, openSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

type Slot = { id:string; start:string; end:string };
type Booking = Slot & { receipt:string };
type Request = { slotId:string; requestId:string; email:string; name:string; consent:true };

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validId = (s:unknown) => typeof s === 'string' && s.length <= 64 && slug.test(s);
const text = (s:unknown):s is string => typeof s === 'string' && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(s);

// Fixed-width UTC strings preserve chronological order in SQLite. Reject
// invalid calendar dates even when Date.parse would roll them into next month.
function utc(value:string):string {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) throw Error('invalid');
  const full = value.length === 20 ? value.slice(0, -1) + '.000Z' : value;
  const date = new Date(full);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== full) throw Error('invalid');
  return full;
}

function checkedSlot(slot:Slot):Slot {
  if (!slot || !validId(slot.id)) throw Error('invalid');
  const start = utc(slot.start), end = utc(slot.end);
  if (end.slice(0, 19) <= start.slice(0, 19)) throw Error('invalid');
  return { id:slot.id, start, end };
}

function privateFile(path:string):string {
  if (!path || path === ':memory:') throw Error('invalid');
  const file = resolve(path);
  // Create without a world-readable interval, even with a permissive umask.
  try {
    closeSync(openSync(file, 'wx', 0o600));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const info = lstatSync(file);
  if (!info.isFile() || info.nlink !== 1 || (info.mode & 0o077) ||
      (process.getuid && process.getuid() !== info.uid)) throw Error('invalid');
  return file;
}

export class ConsultationCalendar {
  #db:DatabaseSync;

  constructor(path:string) {
    this.#db = new DatabaseSync(privateFile(path));
    try {
      this.#db.exec(`
        PRAGMA busy_timeout = 5000;
        PRAGMA synchronous = FULL;
        CREATE TABLE IF NOT EXISTS consultations (
          id TEXT PRIMARY KEY, start TEXT NOT NULL UNIQUE, end TEXT NOT NULL,
          request_id TEXT UNIQUE, fingerprint TEXT, receipt TEXT UNIQUE,
          email TEXT, name TEXT, consent_at TEXT,
          CHECK (start < end),
          CHECK ((request_id IS NULL AND fingerprint IS NULL AND receipt IS NULL AND
                  email IS NULL AND name IS NULL AND consent_at IS NULL) OR
                 (request_id IS NOT NULL AND fingerprint IS NOT NULL AND receipt IS NOT NULL AND
                  email IS NOT NULL AND name IS NOT NULL AND consent_at IS NOT NULL))
        ) STRICT;
      `);
    } catch (error) {
      this.#db.close();
      throw error;
    }
  }

  close():void { this.#db.close(); }

  // Lock before reading so separate processes cannot both pass the overlap
  // or replay check. A failed transaction leaves the original slot untouched.
  #write<T>(operation:()=>T):T {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      this.#db.exec('COMMIT');
      return result;
    } catch (error) {
      if (this.#db.isTransaction) this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  addSlot(slot:Slot):void {
    const {id, start, end} = checkedSlot(slot);
    this.#write(() => {
      const existing = this.#db.prepare('SELECT start, end FROM consultations WHERE id = ?').get(id);
      if (existing?.start === start && existing.end === end) return;
      if (existing || this.#db.prepare(
        'SELECT 1 FROM consultations WHERE start < ? AND end > ? LIMIT 1'
      ).get(end, start)) throw Error('conflict');
      this.#db.prepare('INSERT INTO consultations (id, start, end) VALUES (?, ?, ?)').run(id, start, end);
    });
  }

  slots():Slot[] {
    return this.#db.prepare(`
      SELECT id, start, end FROM consultations WHERE request_id IS NULL AND start > ? ORDER BY start
    `).all(new Date().toISOString()).map(row => ({ ...row } as Slot));
  }

  book(input:Request):Booking {
    if (!input || Object.keys(input).sort().join(',') !== 'consent,email,name,requestId,slotId' ||
        !validId(input.slotId) || input.consent !== true ||
        typeof input.requestId !== 'string' || !uuid.test(input.requestId) ||
        !text(input.email) || input.email.length > 254 || !text(input.name) ||
        input.name.length > 80) throw Error('invalid');
    const id = input.slotId, requestId = input.requestId.toLowerCase();
    const email = input.email.trim().toLowerCase(), name = input.name.trim().normalize('NFC');
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error('invalid');
    // Retain normalized details while requiring the exact submitted values
    // for replay. JSON array order is independent of object key order.
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([id, input.email, input.name, input.consent])).digest('hex');
    return this.#write(() => {
      const prior = this.#db.prepare(`
        SELECT id, start, end, receipt, fingerprint FROM consultations WHERE request_id = ?
      `).get(requestId);
      if (prior) {
        if (prior.fingerprint !== fingerprint) throw Error('conflict');
        return {id, start:String(prior.start), end:String(prior.end), receipt:String(prior.receipt)};
      }
      const receipt = randomUUID(), now = new Date().toISOString();
      const row = this.#db.prepare(`
        UPDATE consultations SET request_id = ?, fingerprint = ?, receipt = ?, email = ?,
          name = ?, consent_at = ? WHERE id = ? AND request_id IS NULL AND start > ?
        RETURNING start, end
      `).get(requestId, fingerprint, receipt, email, name, now, id, now);
      if (!row) throw Error('unavailable');
      return {id, start:String(row.start), end:String(row.end), receipt};
    });
  }
}

export function calendarEvent(slot:Booking):string {
  const { start, end } = checkedSlot(slot);
  if (typeof slot.receipt !== 'string' || !uuid.test(slot.receipt)) throw Error('invalid');
  const stamp = (iso:string) => iso.slice(0, 19).replace(/[-:]/g, '') + 'Z';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TrillionAI Tech//Consultations//EN',
    'BEGIN:VEVENT', 'UID:urn:uuid:' + slot.receipt, 'DTSTAMP:' + stamp(new Date().toISOString()),
    'DTSTART:' + stamp(start), 'DTEND:' + stamp(end),
    'SUMMARY:TrillionAI Tech consultation (test) - no real appointment',
    'CLASS:PRIVATE', 'STATUS:TENTATIVE', 'TRANSP:TRANSPARENT',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
