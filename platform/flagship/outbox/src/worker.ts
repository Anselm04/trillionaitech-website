import { toCrmContact, type CrmGateway } from "./crm.ts";
import type { Logger } from "./log.ts";
import type { OutboxStore } from "./store.ts";
import type { ClaimedJob, OutboxRow } from "./types.ts";

/** The internal operator can use the receipt to look up the private brief. */
export type InternalAlert = Readonly<{
  receipt: string;
  subject: string;
  replyConsent: true;
  marketingConsent: boolean;
}>;

/**
 * The outbox worker.
 *
 * One pass does four things: recover abandoned leases, claim a bounded batch,
 * deliver each claim to the CRM and optional internal inbox, and record the outcome under a fence so a
 * worker that lost its lease cannot overwrite the worker that took over.
 *
 * The algorithm is pure against `OutboxStore` and `CrmGateway`. It never reads a
 * clock of its own (the caller injects one), never talks to the network itself,
 * and never logs visitor data.
 */

export type WorkerOptions = {
  readonly store: OutboxStore;
  readonly crm: CrmGateway;
  /** Optional receipt-keyed, idempotent internal inbox. No default transport. */
  readonly notifyInternal?: (alert: InternalAlert) => Promise<{
    readonly receipt: string;
    readonly notificationId: string;
  }>;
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

function validId(id: unknown): boolean {
  return typeof id === "string" && id.trim() !== "" && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(id);
}

// These are normalized gateway receipts, not raw provider responses. Require
// an unambiguous match before using a CRM receipt to trigger an internal alert.
function confirms(
  ack: unknown, expected: string, key: "recordId" | "notificationId", allowLegacy = false,
): boolean {
  if (ack === null || typeof ack !== "object" || Array.isArray(ack)) return false;
  const proto = Object.getPrototypeOf(ack);
  if (proto !== null && proto !== Object.prototype) return false;
  const value = ack as Record<string, unknown>;
  const keys = Reflect.ownKeys(value);
  if (allowLegacy && keys.length === 1 && keys[0] === "contactId") return validId(value.contactId);
  return keys.length === 2 && keys.includes(key) && keys.includes("receipt") &&
    value.receipt === expected && validId(value[key]);
}

function owns(row: OutboxRow | undefined, job: ClaimedJob): boolean {
  return row?.state === "processing" && row.attempts === job.attempt && row.receipt === job.receipt;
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
  const { store, crm, now, notifyInternal } = options;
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

  const requireAlert = notifyInternal !== undefined;
  result.recovered = await store.recoverExpiredLeases(startedAt, maxAttempts, requireAlert);
  if (result.recovered > 0) {
    log({ event: "outbox.leases_recovered", count: result.recovered });
  }

  // A second external step adds enough latency to starve a preclaimed batch.
  // Lease each alert job just before use. Exclude all earlier receipts from
  // selection even when their retry backoff expires during this same pass.
  const perJob = requireAlert;
  const handled: string[] = [];
  let jobs: ClaimedJob[] = [];
  let claimedAt = startedAt;
  let lastCheck = startedAt;
  function withinLease(index: number): boolean {
    const checkedAt = now();
    if (!(checkedAt >= lastCheck && checkedAt - claimedAt < leaseMs)) {
      // Leave these rows for normal lease recovery or their new owner.
      const count = jobs.length - index;
      result.stale += count;
      log({ event: "outbox.dispatch_window_closed", count });
      return false;
    }
    lastCheck = checkedAt;
    return true;
  }
  for (let position = 0; position < batchSize; position++) {
    if (position === 0 || perJob) {
      // Include the claim round trip. Database and worker clocks may differ.
      claimedAt = now();
      if (claimedAt < lastCheck) break;
      lastCheck = claimedAt;
      jobs = await store.claimDue(claimedAt, perJob ? 1 : batchSize, leaseMs, handled, requireAlert);
      result.claimed += jobs.length;
    }
    const index = perJob ? 0 : position;
    const job = jobs[index];
    if (!job) break;
    if (perJob) handled.push(job.receipt);
    // Later jobs waited behind earlier deliveries. Check their ownership
    // again, then include the read latency in the shared lease budget.
    const row = index === 0 ? undefined : await store.get(job.receipt);
    if (!withinLease(index)) break;
    if (index > 0 && !owns(row, job)) {
      result.stale += 1;
      log({ event: "outbox.stale_claim", receipt: job.receipt, attempt: job.attempt });
      continue;
    }

    // Only explicit reply permission authorizes delivery. Either marketing
    // choice is valid, but absent or malformed choices must never reach a CRM.
    if (job.enquiry.replyConsent !== true || typeof job.enquiry.marketingConsent !== "boolean") {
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
      if (!confirms(ack, job.receipt, "recordId", notifyInternal === undefined)) {
        /*
         * The CRM did not confirm delivery of this enquiry. Throwing here sends the row down
         * the same bounded retry path as a transport failure; the catch below
         * logs no error detail, so nothing from the response can reach a log.
         */
        throw new Error("crm_unacknowledged");
      }
      if (notifyInternal !== undefined) {
        // CRM latency or a concurrent recovery can invalidate our claim before
        // the second side effect. Never start it under an expired or stolen lease.
        const owner = await store.get(job.receipt);
        if (!withinLease(index)) break;
        if (!owns(owner, job)) {
          result.stale += 1;
          log({ event: "outbox.stale_claim", receipt: job.receipt, attempt: job.attempt });
          continue;
        }
        const notice = await notifyInternal({
          receipt: job.receipt, subject: job.enquiry.product,
          replyConsent: job.enquiry.replyConsent, marketingConsent: job.enquiry.marketingConsent,
        });
        if (!confirms(notice, job.receipt, "notificationId")) throw new Error("alert_unacknowledged");
      }
      const fenced = await store.markSent(job.receipt, job.attempt, requireAlert);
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
