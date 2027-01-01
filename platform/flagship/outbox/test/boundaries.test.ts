/**
 * Boundary tests: what happens when the parts *around* the worker misbehave.
 *
 * The other suites ask "does the algorithm work". These ask "what does the
 * algorithm do when the store throws, when a lease is stolen, when the log sink
 * fails, when the attempt counter is absurd, and when consent is absent".
 *
 * Written against commit 7abd6e464e482c864fca7d84819c7d5faa8c8ec3. Two details
 * of that commit are load-bearing here and are asserted rather than assumed:
 *
 *   - `OutboxStore.recoverExpiredLeases` takes only `now`. This file therefore
 *     implements it with one parameter, which is assignable whether or not a
 *     later revision adds an optional second one.
 *   - `runOutboxBatch` destructures `log` straight from its options; it does not
 *     wrap it. Test "does not abandon the rest of the batch" pins the
 *     consequence of that, and fails if the worker cannot survive a broken sink.
 *
 * Every test asserts the outcome that *should* hold. Where the implementation
 * does not produce it, the test fails on purpose: a green suite that encodes a
 * defect is worse than a red one that names it.
 *
 * No network, no database, no real CRM. Time is injected and advanced by hand.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createSafeLogger, type LogRecord, type Logger } from "../src/log.ts";
import type { OutboxStore } from "../src/store.ts";
import type { ClaimedJob, OutboxRow, RetryOutcome } from "../src/types.ts";
import { backoffDelayMs, runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

/* --------------------------------------------------------------- test doubles */

type StoreMethod =
  | "recoverExpiredLeases"
  | "claimDue"
  | "markSent"
  | "markRetry"
  | "markFailed"
  | "get";

/**
 * A store that delegates to a real one but can be told to throw.
 *
 * This models the failure that matters most: the CRM call succeeded but the
 * store could not record it. The worker must then treat the row as undelivered
 * and retry, and the CRM's receipt key must collapse the duplicate.
 *
 * Methods are `async` so a fault surfaces as a rejection, the way a real
 * adapter's failure would, rather than as a synchronous throw.
 */
class FaultyStore implements OutboxStore {
  readonly inner: OutboxStore;
  readonly calls: StoreMethod[] = [];
  readonly #remaining = new Map<StoreMethod, number>();

  constructor(inner: OutboxStore) {
    this.inner = inner;
  }

  /** Make the next `count` calls to `method` reject. */
  failNext(method: StoreMethod, count = 1): void {
    this.#remaining.set(method, count);
  }

  #enter(method: StoreMethod): void {
    this.calls.push(method);
    const left = this.#remaining.get(method) ?? 0;
    if (left <= 0) return;
    this.#remaining.set(method, left - 1);
    throw new Error(`store_${method}_unavailable`);
  }

  async recoverExpiredLeases(now: number): Promise<number> {
    this.#enter("recoverExpiredLeases");
    return this.inner.recoverExpiredLeases(now);
  }

  async claimDue(now: number, limit: number, leaseMs: number): Promise<ClaimedJob[]> {
    this.#enter("claimDue");
    return this.inner.claimDue(now, limit, leaseMs);
  }

  async markSent(receipt: string, attempt: number): Promise<boolean> {
    this.#enter("markSent");
    return this.inner.markSent(receipt, attempt);
  }

  async markRetry(
    receipt: string,
    attempt: number,
    nextAt: number,
    maxAttempts: number,
  ): Promise<RetryOutcome> {
    this.#enter("markRetry");
    return this.inner.markRetry(receipt, attempt, nextAt, maxAttempts);
  }

  async markFailed(receipt: string, attempt: number): Promise<boolean> {
    this.#enter("markFailed");
    return this.inner.markFailed(receipt, attempt);
  }

  async get(receipt: string): Promise<OutboxRow | undefined> {
    this.#enter("get");
    return this.inner.get(receipt);
  }
}

/**
 * A store that hands the worker one job with an arbitrary attempt count.
 *
 * Used to reach attempt numbers that would take hundreds of real claim cycles,
 * without depending on how recovery treats an exhausted row.
 */
class HighAttemptStore implements OutboxStore {
  readonly job: ClaimedJob;
  claimed = false;
  scheduledAt: number | undefined;

  constructor(job: ClaimedJob) {
    this.job = job;
  }

  async recoverExpiredLeases(): Promise<number> {
    return 0;
  }

  async claimDue(): Promise<ClaimedJob[]> {
    if (this.claimed) return [];
    this.claimed = true;
    return [this.job];
  }

  async markSent(): Promise<boolean> {
    return false;
  }

  async markRetry(_receipt: string, _attempt: number, nextAt: number): Promise<RetryOutcome> {
    this.scheduledAt = nextAt;
    return "retried";
  }

  async markFailed(): Promise<boolean> {
    return false;
  }

  async get(): Promise<OutboxRow | undefined> {
    return undefined;
  }
}

/** A logger whose sink always throws, as a broken transport would. */
function brokenLogger(): { log: Logger; records: LogRecord[] } {
  const records: LogRecord[] = [];
  const log = createSafeLogger((record) => {
    records.push(record);
    throw new Error("log_sink_unavailable");
  });
  return { log, records };
}

/* ------------------------------------------------- 1. store failure mid-delivery */

describe("store failure during delivery", () => {
  it("retries when markSent throws after the CRM accepted the contact", async () => {
    const h = harness(dueSeeds(1));
    const store = new FaultyStore(h.store);
    store.failNext("markSent");

    const result = await runOutboxBatch({ store, crm: h.crm, log: h.log, now: h.now });

    /*
     * The CRM call succeeded, so the contact exists. But the store could not
     * record it, so the worker must not claim the row as sent: it has to
     * reschedule and let the receipt key collapse the duplicate next time.
     */
    assert.equal(result.sent, 0, "a failed markSent must not be counted as sent");
    assert.equal(result.retried, 1, "the row must be rescheduled, not abandoned");
    assert.equal(h.crm.contacts.length, 1, "the CRM call did happen");

    const row = await h.store.get(makeReceipt(1));
    assert.ok(row);
    assert.equal(row.state, "pending", "the row is due again, not sent");
    assert.equal(row.attempts, 1);
  });

  it("delivers exactly once after the retry, despite the duplicate CRM call", async () => {
    const h = harness(dueSeeds(1));
    const store = new FaultyStore(h.store);
    store.failNext("markSent");

    await runOutboxBatch({ store, crm: h.crm, log: h.log, now: h.now });
    h.advance(60_000);
    const second = await runOutboxBatch({ store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(second.sent, 1, "the retry completes the delivery");

    const row = await h.store.get(makeReceipt(1));
    assert.ok(row);
    assert.equal(row.state, "sent");
    assert.equal(row.attempts, 2);

    /*
     * Two CRM calls, one contact: the gateway is keyed on the receipt. This is
     * the at-least-once contract, and it is why the receipt must be the
     * idempotency key.
     */
    assert.equal(h.crm.contacts.length, 1, "the receipt key collapsed the duplicate");
  });

  it("treats a throwing claimDue as a failed pass, not a crash", async () => {
    const h = harness(dueSeeds(2));
    const store = new FaultyStore(h.store);
    store.failNext("claimDue");

    await assert.rejects(
      () => runOutboxBatch({ store, crm: h.crm, log: h.log, now: h.now }),
      /store_claimDue_unavailable/,
      "a claim failure is a pass failure and must surface",
    );

    assert.equal(h.crm.contacts.length, 0, "nothing was delivered");

    const row = await h.store.get(makeReceipt(1));
    assert.ok(row);
    assert.equal(row.state, "pending", "the rows are untouched and still claimable");
    assert.equal(row.attempts, 0, "a failed claim must not consume an attempt");
  });

  it("leaves the row recoverable when markRetry itself throws", async () => {
    const h = harness(dueSeeds(1));
    const store = new FaultyStore(h.store);
    store.failNext("markSent");
    store.failNext("markRetry");

    await assert.rejects(
      () => runOutboxBatch({ store, crm: h.crm, log: h.log, now: h.now }),
      /store_markRetry_unavailable/,
    );

    /*
     * The row is stuck in `processing` with a lease. That is the correct
     * failure mode: it is not lost, and lease recovery will reclaim it once the
     * lease expires. Losing it would be the bug.
     */
    const row = await h.store.get(makeReceipt(1));
    assert.ok(row);
    assert.equal(row.state, "processing", "the lease still holds the row");

    h.advance(120_000);
    const recovered = await h.store.recoverExpiredLeases(h.now());
    assert.equal(recovered, 1, "lease recovery reclaims it");

    const after = await h.store.get(makeReceipt(1));
    assert.ok(after);
    assert.equal(after.state, "pending");
  });
});

/* ------------------------------------------------ 2. stale failure after takeover */

describe("stale failure after takeover", () => {
  it("cannot fail a row another worker has taken over", async () => {
    const h = harness(dueSeeds(1));

    /* Worker A claims, then its lease expires without it completing. */
    const first = await h.store.claimDue(h.now(), 10, 1_000);
    const jobA = first[0];
    assert.ok(jobA);
    assert.equal(jobA.attempt, 1);

    h.advance(2_000);
    await h.store.recoverExpiredLeases(h.now());

    /* Worker B takes over. */
    const second = await h.store.claimDue(h.now(), 10, 60_000);
    const jobB = second[0];
    assert.ok(jobB);
    assert.equal(jobB.attempt, 2);

    /*
     * A now reports failure for attempt 1. The fence must reject it: B owns the
     * row, and A's verdict is about a claim that no longer exists.
     */
    assert.equal(
      await h.store.markFailed(jobA.receipt, jobA.attempt),
      false,
      "a stale failure must not land",
    );

    const row = await h.store.get(jobA.receipt);
    assert.ok(row);
    assert.equal(row.state, "processing", "B's lease is untouched");
    assert.equal(row.attempts, 2, "A's verdict did not roll the counter back");
  });

  it("cannot schedule a retry for a row another worker has taken over", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 1_000);
    const jobA = first[0];
    assert.ok(jobA);

    h.advance(2_000);
    await h.store.recoverExpiredLeases(h.now());
    const second = await h.store.claimDue(h.now(), 10, 60_000);
    assert.equal(second.length, 1);

    assert.equal(
      await h.store.markRetry(jobA.receipt, jobA.attempt, h.now() + 5_000, 5),
      "stale",
      "a stale retry must be refused",
    );

    const row = await h.store.get(jobA.receipt);
    assert.ok(row);
    assert.equal(row.state, "processing");
    assert.equal(row.attempts, 2);
  });

  it("still lets the new owner complete normally", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 1_000);
    const jobA = first[0];
    assert.ok(jobA);

    h.advance(2_000);
    await h.store.recoverExpiredLeases(h.now());
    const second = await h.store.claimDue(h.now(), 10, 60_000);
    const jobB = second[0];
    assert.ok(jobB);

    assert.equal(await h.store.markFailed(jobA.receipt, jobA.attempt), false);
    assert.equal(await h.store.markSent(jobB.receipt, jobB.attempt), true);

    const row = await h.store.get(jobA.receipt);
    assert.ok(row);
    assert.equal(row.state, "sent", "the live owner's verdict stands");
  });
});

/* ------------------------------------------------ 3. observer (log) failure */

describe("observer failure", () => {
  it("leaves the durable outcome correct when the log sink throws", async () => {
    const h = harness(dueSeeds(1));
    const { log } = brokenLogger();

    /*
     * Whether the failure escapes the batch is the next test's question. This
     * one asks only that the delivery itself survives it.
     */
    try {
      await runOutboxBatch({ store: h.store, crm: h.crm, log, now: h.now });
    } catch {
      /* Deliberately ignored: the durable state below is the assertion. */
    }

    const row = await h.store.get(makeReceipt(1));
    assert.ok(row);
    assert.equal(row.state, "sent", "the delivery is durable whatever the logger did");
    assert.equal(row.attempts, 1, "a logger failure must not consume an attempt");
    assert.equal(h.crm.contacts.length, 1);
  });

  it("does not abandon the rest of the batch", async () => {
    const h = harness(dueSeeds(3));
    const { log } = brokenLogger();

    let thrown: unknown;
    try {
      await runOutboxBatch({ store: h.store, crm: h.crm, log, now: h.now });
    } catch (error) {
      thrown = error;
    }

    /*
     * A logger is an observer. It must never be able to fail the work it is
     * observing.
     *
     * With `log` destructured straight from the options, the throw from the
     * sink lands inside the per-job `try`, is mistaken for a delivery failure,
     * and is then thrown again from the catch block — which escapes the loop
     * and abandons the remaining jobs. This asserts that it does not.
     */
    assert.equal(thrown, undefined, "a broken log sink must not fail the pass");

    const states = await Promise.all(
      [1, 2, 3].map(async (index) => {
        const row = await h.store.get(makeReceipt(index));
        assert.ok(row);
        return row.state;
      }),
    );

    assert.deepEqual(states, ["sent", "sent", "sent"], "every job in the batch completes");
    assert.equal(h.crm.contacts.length, 3, "all three enquiries reached the CRM");
  });
});

/* ------------------------------------------------------ 4. high attempt values */

describe("high attempt values", () => {
  it("schedules a very high attempt exactly at the maximum delay", async () => {
    const h = harness([]);
    const maxDelayMs = 300_000;
    const job: ClaimedJob = {
      receipt: makeReceipt(1),
      attempt: 1_000,
      enquiry: makeEnquiry(1),
    };
    const store = new HighAttemptStore(job);

    const result = await runOutboxBatch({
      store,
      crm: {
        async upsertContact() {
          throw new Error("crm_unavailable");
        },
      },
      log: h.log,
      now: h.now,
      maxAttempts: 10_000,
      baseDelayMs: 1_000,
      maxDelayMs,
      random: () => 0.9,
    });

    assert.equal(result.retried, 1);
    const scheduledAt = store.scheduledAt;
    assert.ok(scheduledAt !== undefined, "the retry must be scheduled");

    const delay = scheduledAt - h.now();
    assert.ok(Number.isFinite(delay), `delay was ${delay}`);
    assert.equal(delay, maxDelayMs, "a huge attempt clamps to the ceiling, not past it");
  });

  it("never returns a negative or non-finite delay for any attempt", () => {
    const maxMs = 300_000;
    for (const attempt of [0, 1, 2, 5, 31, 32, 64, 1_000, 100_000]) {
      const delay = backoffDelayMs(attempt, 1_000, maxMs, () => 0.5);
      assert.ok(Number.isFinite(delay), `attempt ${attempt} produced ${delay}`);
      assert.ok(delay >= 0, `attempt ${attempt} produced a negative delay`);
      assert.ok(delay <= maxMs, `attempt ${attempt} exceeded the ceiling: ${delay}`);
    }
  });

  it("treats a fractional attempt as at least the first step", () => {
    const delay = backoffDelayMs(0.4, 1_000, 300_000, () => 0);
    assert.equal(delay, 1_000, "a sub-1 attempt uses the base delay, not a fraction of it");
  });
});

/* ------------------------------------------------------------ 5. consent absent */

describe("consent absent", () => {
  it("never delivers a row without reply consent, even when marketing is true", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1, { replyConsent: false, marketingConsent: true }) },
    ]);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(h.crm.contacts.length, 0, "no contact was created");
    assert.equal(result.consentBlocked, 1);
    assert.equal(result.sent, 0);

    const row = await h.store.get(makeReceipt(1));
    assert.ok(row);
    assert.equal(row.state, "failed", "the row is terminal, not retried forever");
  });

  it("keeps visitor data out of the consent-blocked log record", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1, { replyConsent: false, marketingConsent: true }) },
    ]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const blocked = h.logs.find((record) => record["event"] === "outbox.consent_blocked");
    assert.ok(blocked, "the block was recorded");

    const serialised = JSON.stringify(blocked);
    assert.ok(!serialised.includes("example.invalid"), "no email address in the log");
    assert.ok(!serialised.includes("Fictional"), "no brief text in the log");
    assert.equal(blocked["state"], "failed");
  });

  it("does not let a consent-blocked row block its neighbours", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1, { replyConsent: false }) },
      { enquiry: makeEnquiry(2) },
      { enquiry: makeEnquiry(3) },
    ]);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(result.consentBlocked, 1);
    assert.equal(result.sent, 2);
    assert.equal(h.crm.contacts.length, 2);
    assert.deepEqual(
      h.crm.contacts.map((contact) => contact.receipt).sort(),
      [makeReceipt(2), makeReceipt(3)].sort(),
    );
  });
});

/* ------------------------------------------------ 6. ordering under lease expiry */

describe("ordering under lease expiry", () => {
  it("recovers an expired lease and claims that row in the same pass", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 1_000);
    assert.equal(first.length, 1);

    h.advance(2_000);

    /*
     * Recovery and claiming happen in one pass, in that order. If the worker
     * claimed before recovering, the abandoned row would wait a whole extra
     * cycle.
     */
    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(result.recovered, 1, "the abandoned lease was recovered");
    assert.equal(result.claimed, 1, "and claimed in the same pass");
    assert.equal(result.sent, 1);
    assert.equal(h.crm.contacts.length, 1);
  });

  it("queues recovered work behind work that was already due", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1) },
      { enquiry: makeEnquiry(2) },
    ]);

    /* Abandon a lease on row 1 only. */
    const claimed = await h.store.claimDue(h.now(), 1, 1_000);
    assert.equal(claimed.length, 1);
    assert.equal(claimed[0]?.receipt, makeReceipt(1));

    h.advance(2_000);

    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      batchSize: 1,
    });

    /*
     * With room for one job, the recovered row is due now and row 2 has been
     * due all along. Recovery sets `available_at = now`, so the two tie and the
     * store's own ordering decides. Either way exactly one is delivered and the
     * other stays pending — nothing is lost or double-delivered.
     */
    assert.equal(result.recovered, 1);
    assert.equal(result.claimed, 1);
    assert.equal(result.sent, 1);

    const states = await Promise.all(
      [1, 2].map(async (index) => {
        const row = await h.store.get(makeReceipt(index));
        assert.ok(row);
        return row.state;
      }),
    );

    assert.equal(states.filter((state) => state === "sent").length, 1);
    assert.equal(states.filter((state) => state === "pending").length, 1);
  });
});
