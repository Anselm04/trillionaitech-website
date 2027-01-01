import type { ClaimedJob, Enquiry, OutboxRow, OutboxState, RetryOutcome } from "./types.ts";

/**
 * The persistence contract the worker is written against.
 *
 * Every method maps to one statement in `sql.ts`. Keeping the interface this
 * narrow is what lets the whole algorithm be tested without a database, and
 * what lets the Postgres adapter be swapped for another store later.
 */
export type OutboxStore = {
  /** Return abandoned leases to the queue. Resolves with how many were recovered. */
  recoverExpiredLeases(now: number, maxAttempts?: number): Promise<number>;
  /** Atomically lease up to `limit` due rows, skipping this pass's earlier receipts. */
  claimDue(now: number, limit: number, leaseMs: number, exclude?: readonly string[]): Promise<ClaimedJob[]>;
  /** Record delivery. Resolves `false` when the fence is stale. */
  markSent(receipt: string, attempt: number): Promise<boolean>;
  /** Reschedule with backoff, or fail once `maxAttempts` are spent. */
  markRetry(
    receipt: string,
    attempt: number,
    nextAt: number,
    maxAttempts: number,
  ): Promise<RetryOutcome>;
  /** Terminal failure. Resolves `false` when the fence is stale. */
  markFailed(receipt: string, attempt: number): Promise<boolean>;
  /** Read one row. Diagnostics and tests only. */
  get(receipt: string): Promise<OutboxRow | undefined>;
};

export type OutboxSeed = {
  readonly enquiry: Enquiry;
  /** Earliest claim time. Defaults to 0, i.e. due at any clock value. */
  readonly availableAt?: number;
};

type MutableRow = {
  state: OutboxState;
  attempts: number;
  availableAt: number;
};

/**
 * In-memory implementation of the same contract, for tests.
 *
 * Atomicity note: JavaScript runs one task at a time, so the reservation loop in
 * `claimDue` is atomic by construction — the `await` sits *before* it, which is
 * where a real network round trip would sit. That models the real guarantee
 * (`FOR UPDATE SKIP LOCKED`) closely enough to test the worker's coordination,
 * but it is not a substitute for running the SQL: see README "What is verified".
 */
export class InMemoryOutboxStore implements OutboxStore {
  #enquiries = new Map<string, Enquiry>();
  #rows = new Map<string, MutableRow>();
  #latency: boolean;

  constructor(seeds: readonly OutboxSeed[], options: { readonly latency?: boolean } = {}) {
    this.#latency = options.latency ?? true;
    for (const seed of seeds) {
      this.#enquiries.set(seed.enquiry.receipt, seed.enquiry);
      this.#rows.set(seed.enquiry.receipt, {
        state: "pending",
        attempts: 0,
        availableAt: seed.availableAt ?? 0,
      });
    }
  }

  async recoverExpiredLeases(now: number, maxAttempts = 5): Promise<number> {
    if (this.#latency) await Promise.resolve();
    let recovered = 0;
    for (const row of this.#rows.values()) {
      if (row.state === "processing" && row.availableAt <= now) {
        row.state = row.attempts >= maxAttempts ? "failed" : "pending";
        row.availableAt = now;
        recovered += 1;
      }
    }
    return recovered;
  }

  async claimDue(now: number, limit: number, leaseMs: number, exclude: readonly string[] = []): Promise<ClaimedJob[]> {
    if (this.#latency) await Promise.resolve();

    const skipped = new Set(exclude);
    const due = [...this.#rows.entries()]
      .filter(([id, row]) => !skipped.has(id) && row.state === "pending" && row.availableAt <= now)
      .sort((a, b) => a[1].availableAt - b[1].availableAt || a[0].localeCompare(b[0]))
      .slice(0, Math.max(0, limit));

    const claimed: ClaimedJob[] = [];
    for (const [receipt, row] of due) {
      /* Re-check inside the reservation loop: this is the atomic check-and-set. */
      if (row.state !== "pending" || row.availableAt > now) continue;
      const enquiry = this.#enquiries.get(receipt);
      if (!enquiry) continue;
      row.state = "processing";
      row.attempts += 1;
      row.availableAt = now + leaseMs;
      claimed.push({ receipt, attempt: row.attempts, enquiry });
    }
    return claimed;
  }

  async markSent(receipt: string, attempt: number): Promise<boolean> {
    const row = this.#rows.get(receipt);
    if (!row || row.state !== "processing" || row.attempts !== attempt) return false;
    row.state = "sent";
    return true;
  }

  async markRetry(
    receipt: string,
    attempt: number,
    nextAt: number,
    maxAttempts: number,
  ): Promise<RetryOutcome> {
    const row = this.#rows.get(receipt);
    if (!row || row.state !== "processing" || row.attempts !== attempt) return "stale";
    if (row.attempts >= maxAttempts) {
      row.state = "failed";
      return "failed";
    }
    row.state = "pending";
    row.availableAt = nextAt;
    return "retried";
  }

  async markFailed(receipt: string, attempt: number): Promise<boolean> {
    const row = this.#rows.get(receipt);
    if (!row || row.state !== "processing" || row.attempts !== attempt) return false;
    row.state = "failed";
    return true;
  }

  async get(receipt: string): Promise<OutboxRow | undefined> {
    const row = this.#rows.get(receipt);
    if (!row) return undefined;
    return {
      receipt,
      state: row.state,
      attempts: row.attempts,
      availableAt: row.availableAt,
    };
  }
}
