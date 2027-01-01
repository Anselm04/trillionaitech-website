/**
 * Logging for the outbox worker.
 *
 * The rule is absolute: a log line never carries a name, an email address or a
 * brief. Those are the visitor's data, and a worker that runs unattended for
 * months will eventually log to somewhere it should not.
 *
 * Two layers enforce it:
 *   1. The worker only ever builds records from the allowlisted fields below.
 *   2. `createSafeLogger` re-checks every record before it reaches the sink and
 *      drops unknown fields and anything that looks like an email address.
 *
 * Layer 2 is the one that survives a future edit to layer 1.
 */

export type LogRecord = {
  readonly event: string;
  readonly [field: string]: string | number;
};

export type Logger = (record: LogRecord) => void;

const ALLOWED_FIELDS = new Set([
  "event",
  "receipt",
  "attempt",
  "state",
  "reason",
  "count",
]);

const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export function createSafeLogger(sink: (record: LogRecord) => void): Logger {
  return (record) => {
    const safe: Record<string, string | number> = {};
    for (const [field, value] of Object.entries(record)) {
      if (!ALLOWED_FIELDS.has(field)) continue;
      if (typeof value === "string" && EMAIL_LIKE.test(value)) continue;
      safe[field] = value;
    }
    if (typeof safe["event"] !== "string") return;
    sink(safe as unknown as LogRecord);
  };
}

/** Discards everything. Useful when a caller wants the work but not the noise. */
export const silentLogger: Logger = () => {};
