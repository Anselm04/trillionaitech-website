import { toCrmContact, type CrmGateway } from "./crm.ts";
import type { Logger } from "./log.ts";
import type { OutboxStore } from "./store.ts";

/**
 * The outbox worker.
 *
 * One pass does four things: recover abandoned leases, claim a bounded batch,
 * deliver each claim to the CRM, and record the outcome under a fence so a
 * worker that lost its lease cannot overwrite the worker that took over.
 *
 * The algorithm is pure against `OutboxStore` and `CrmGateway`. It never reads a
 * clock of its own (the caller injects one), never talks to the network itself,
 * and never logs visitor data.
 */

export type WorkerOptions = {
  readonly store: OutboxStore;
  readonly crm: CrmGateway;
  readonly log: Logger;
  /** Injected clock, epoch milliseconds. */
  readonly now: () => number;
  /** Injected randomness for backoff jitter, in [0, 1). */
  readonly random?: () => number;
  /** How long a claim is held before another worker may reclaim it. */
  readonly leaseMs?: number;
  /** Total attempts allowed per row, including the first. */
  readonly maxAttempts?: number;
  readonly baseDelayMs?: number;
  readonly maxDelayMs?: number;
  readonly batchSize?: number;
};

export type BatchResult = {
  recovered: number;
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  stale: number;
  consentBlocked: number;
};

const DEFAULTS = {
  leaseMs: 60_000,
  maxAttempts: 5,
  baseDelayMs: 1_000,
  maxDelayMs: 300_000,
  batchSize: 20,
} as const;

/**
 * Exponential backoff with bounded jitter.
 *
 * Bounded twice: the exponential term is clamped to `maxMs`, and the jittered
 * result is clamped again, so no attempt can schedule further out than `maxMs`.
 */
export function backoffDelayMs(
  attempt: number,
  baseMs: number,
  maxMs: number,
  random: () => number,
): number {
  const step = Math.max(1, Math.floor(attempt));
  const exponential = Math.min(maxMs, baseMs * 2 ** (step - 1));
  const jitter = Math.floor(exponential * 0.2 * random());
  return Math.min(maxMs, exponential + jitter);
}

/**
 * Whether a CRM response is a usable acknowledgement.
 *
 * `CrmGateway.upsertContact` is typed to resolve a `CrmReceipt`, but that type
 * is our expectation of the destination, not a guarantee from it: a proxy, a
 * changed endpoint or a bug can resolve `null`, `undefined`, a bare string or
 * an object whose `contactId` is blank. Marking a row sent on any of those
 * would record a delivery the CRM never confirmed, so the response must be a
 * non-null object carrying a string `contactId` that is non-empty once trimmed.
 * The value itself is never logged.
 */
function isAcknowledged(ack: unknown): boolean {
  if (ack === null || typeof ack !== "object") return false;
  const contactId = (ack as { readonly contactId?: unknown }).contactId;
  return typeof contactId === "string" && contactId.trim() !== "";
}

function emptyResult(): BatchResult {
  return {
    recovered: 0,
    claimed: 0,
    sent: 0,
    retried: 0,
    failed: 0,
    stale: 0,
    consentBlocked: 0,
  };
}

/**
 * Run one bounded pass.
 *
 * Delivery is at-least-once by design: a crash between the CRM call and
 * `markSent` means the row is retried, and the CRM's receipt idempotency key
 * collapses the duplicate. At-most-once would silently drop enquiries, which is
 * the worse failure for a lead pipeline.
 */
export async function runOutboxBatch(options: WorkerOptions): Promise<BatchResult> {
  const { store, crm, now } = options;
  const log: Logger = (record) => {
    try { options.log(record); } catch { /* A telemetry failure must never reschedule a delivery. */ }
  };
  const leaseMs = options.leaseMs ?? DEFAULTS.leaseMs;
  const maxAttempts = options.maxAttempts ?? DEFAULTS.maxAttempts;
  const baseDelayMs = options.baseDelayMs ?? DEFAULTS.baseDelayMs;
  const maxDelayMs = options.maxDelayMs ?? DEFAULTS.maxDelayMs;
  const batchSize = options.batchSize ?? DEFAULTS.batchSize;
  const random = options.random ?? Math.random;

  const result = emptyResult();
  const startedAt = now();

  result.recovered = await store.recoverExpiredLeases(startedAt, maxAttempts);
  if (result.recovered > 0) {
    log({ event: "outbox.leases_recovered", count: result.recovered });
  }

  const jobs = await store.claimDue(startedAt, batchSize, leaseMs);
  result.claimed = jobs.length;

  for (const job of jobs) {
    /*
     * Consent gate.
     *
     * `reply_consent` is CHECKed true in the schema, so this should be
     * unreachable. It is here anyway: the database constraint is the last line,
     * not the only one, and a row that somehow arrived without permission must
     * never be delivered. Marketing consent is deliberately not consulted —
     * opting in to marketing is not permission to answer an enquiry, and
     * answering an enquiry is not permission to market.
     */
    if (job.enquiry.replyConsent !== true) {
      const marked = await store.markFailed(job.receipt, job.attempt);
      result.consentBlocked += 1;
      if (marked) result.failed += 1;
      log({
        event: "outbox.consent_blocked",
        receipt: job.receipt,
        attempt: job.attempt,
        state: marked ? "failed" : "stale",
      });
      continue;
    }

    try {
      const ack = await crm.upsertContact(toCrmContact(job.enquiry));
      if (!isAcknowledged(ack)) {
        /*
         * The CRM resolved without a usable contact id, so it did not confirm a
         * contact and this is not a delivery. Throwing here sends the row down
         * the same bounded retry path as a transport failure; the catch below
         * logs no error detail, so nothing from the response can reach a log.
         */
        throw new Error("crm_unacknowledged");
      }
      const fenced = await store.markSent(job.receipt, job.attempt);
      if (fenced) {
        result.sent += 1;
        log({ event: "outbox.sent", receipt: job.receipt, attempt: job.attempt, state: "sent" });
      } else {
        /*
         * The lease expired while the CRM call was in flight and another worker
         * took the row. Its outcome stands; ours is discarded. The CRM already
         * collapsed the duplicate on the receipt key.
         */
        result.stale += 1;
        log({
          event: "outbox.stale_completion",
          receipt: job.receipt,
          attempt: job.attempt,
          state: "processing",
        });
      }
    } catch {
      /*
       * The error is deliberately not logged. A CRM error body can echo the
       * payload it rejected, which is exactly the visitor data that must not
       * reach a log.
       */
      const delay = backoffDelayMs(job.attempt, baseDelayMs, maxDelayMs, random);
      const outcome = await store.markRetry(job.receipt, job.attempt, now() + delay, maxAttempts);
      if (outcome === "retried") {
        result.retried += 1;
        log({
          event: "outbox.retry_scheduled",
          receipt: job.receipt,
          attempt: job.attempt,
          state: "pending",
          count: delay,
        });
      } else if (outcome === "failed") {
        result.failed += 1;
        log({
          event: "outbox.attempts_exhausted",
          receipt: job.receipt,
          attempt: job.attempt,
          state: "failed",
        });
      } else {
        result.stale += 1;
        log({
          event: "outbox.stale_completion",
          receipt: job.receipt,
          attempt: job.attempt,
          state: "processing",
        });
      }
    }
  }

  return result;
}

/**
 * Run passes until nothing is claimable.
 *
 * `maxBatches` is a hard stop so a misconfigured store cannot spin forever. It
 * is not a retry budget — the per-row attempt limit is.
 */
export async function drainOutbox(
  options: WorkerOptions & { readonly maxBatches?: number },
): Promise<BatchResult> {
  const maxBatches = options.maxBatches ?? 50;
  const total = emptyResult();

  for (let pass = 0; pass < maxBatches; pass += 1) {
    const batch = await runOutboxBatch(options);
    total.recovered += batch.recovered;
    total.claimed += batch.claimed;
    total.sent += batch.sent;
    total.retried += batch.retried;
    total.failed += batch.failed;
    total.stale += batch.stale;
    total.consentBlocked += batch.consentBlocked;
    if (batch.claimed === 0) break;
  }

  return total;
}
