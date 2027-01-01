import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { backoffDelayMs, drainOutbox, runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeReceipt } from "./fixtures.ts";

const zero = () => 0;
const almostOne = () => 0.999999;

describe("retries", () => {
  it("retries a failed delivery and succeeds on a later attempt", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(2);
    const options = {
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      baseDelayMs: 1_000,
      maxDelayMs: 8_000,
      maxAttempts: 5,
    } as const;

    const first = await runOutboxBatch(options);
    assert.equal(first.retried, 1);
    assert.equal(first.sent, 0);

    h.advance(8_000);
    const second = await runOutboxBatch(options);
    assert.equal(second.retried, 1);

    h.advance(8_000);
    const third = await runOutboxBatch(options);
    assert.equal(third.sent, 1);

    const row = await h.store.get(makeReceipt(1));
    assert.equal(row?.state, "sent");
    assert.equal(row?.attempts, 3);
    assert.equal(h.crm.contacts.length, 1);
  });

  it("gives up after the attempt limit and never claims the row again", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(99);
    const options = {
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      baseDelayMs: 1_000,
      maxDelayMs: 4_000,
      maxAttempts: 3,
    } as const;

    for (let pass = 0; pass < 6; pass += 1) {
      await runOutboxBatch(options);
      h.advance(4_000);
    }

    const row = await h.store.get(makeReceipt(1));
    assert.equal(row?.state, "failed");
    assert.equal(row?.attempts, 3, "attempts stop at the limit");
    assert.equal(h.crm.attempts.length, 3, "the CRM saw exactly three attempts");
  });

  it("backoff is bounded and never decreases", () => {
    let previous = 0;
    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const delay = backoffDelayMs(attempt, 1_000, 30_000, zero);
      assert.ok(delay >= previous, `attempt ${attempt} went backwards`);
      assert.ok(delay <= 30_000, `attempt ${attempt} exceeded the ceiling`);
      previous = delay;
    }

    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const jittered = backoffDelayMs(attempt, 1_000, 30_000, almostOne);
      assert.ok(jittered <= 30_000, "jitter must not exceed the ceiling");
      assert.ok(jittered >= backoffDelayMs(attempt, 1_000, 30_000, zero));
    }
  });

  it("drain stops once nothing is claimable", async () => {
    const h = harness(dueSeeds(3));

    const total = await drainOutbox({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(total.sent, 3);
    assert.equal(h.crm.contacts.length, 3);
  });

  it("a retry scheduled in the future is not claimed early", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(1);
    const options = {
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      baseDelayMs: 5_000,
      maxDelayMs: 5_000,
    } as const;

    await runOutboxBatch(options);
    h.advance(1_000);
    const early = await runOutboxBatch(options);
    assert.equal(early.claimed, 0);

    h.advance(5_000);
    const due = await runOutboxBatch(options);
    assert.equal(due.claimed, 1);
    assert.equal(due.sent, 1);
  });
});
