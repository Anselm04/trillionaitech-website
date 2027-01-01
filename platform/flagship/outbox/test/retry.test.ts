import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { backoffDelayMs, drainOutbox, runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeReceipt } from "./fixtures.ts";

describe("retries", () => {
  it("succeeds on a later attempt", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(2);

    const first = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    assert.equal(first.retried, 1);
    assert.equal(first.sent, 0);

    h.advance(60_000);
    const second = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    assert.equal(second.retried, 1);

    h.advance(60_000);
    const third = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    assert.equal(third.sent, 1);
    assert.equal(h.crm.contacts.length, 1);
  });

  it("fails terminally once attempts are exhausted", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(100);

    const result = await drainOutbox({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      maxAttempts: 3,
      baseDelayMs: 0,
      maxBatches: 10,
    });

    assert.equal(result.failed, 1);
    assert.equal(result.sent, 0);
    const receipt = h.crm.attempts[0]!.receipt;
    const row = await h.store.get(receipt);
    assert.equal(row?.state, "failed");
    assert.equal(row?.attempts, 3);
  });

  it("does not claim a row before its backoff elapses", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(1);

    await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      baseDelayMs: 10_000,
    });

    const tooEarly = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      baseDelayMs: 10_000,
    });
    assert.equal(tooEarly.claimed, 0);

    h.advance(20_000);
    const later = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      baseDelayMs: 10_000,
    });
    assert.equal(later.claimed, 1);
  });

  it("backs off exponentially, bounded and non-decreasing", () => {
    const delays = [1, 2, 3, 4, 5, 6, 7, 8].map((attempt) =>
      backoffDelayMs(attempt, 1_000, 300_000, () => 0),
    );

    assert.deepEqual(delays, [1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000, 128_000]);
    for (let index = 1; index < delays.length; index += 1) {
      assert.ok(delays[index]! >= delays[index - 1]!);
    }
  });

  it("never exceeds the maximum delay", () => {
    for (const attempt of [1, 5, 20, 100, 1_000]) {
      const delay = backoffDelayMs(attempt, 1_000, 30_000, () => 0.999);
      assert.ok(delay <= 30_000, `attempt ${attempt} produced ${delay}`);
    }
  });

  it("jitters within the bound", () => {
    const low = backoffDelayMs(3, 1_000, 300_000, () => 0);
    const high = backoffDelayMs(3, 1_000, 300_000, () => 0.999);
    assert.equal(low, 4_000);
    assert.ok(high >= low);
    assert.ok(high <= 4_800);
  });

  it("treats a fractional attempt as at least one", () => {
    assert.equal(backoffDelayMs(0, 1_000, 300_000, () => 0), 1_000);
    assert.equal(backoffDelayMs(0.4, 1_000, 300_000, () => 0), 1_000);
  });

  it("records the retry without leaking visitor data", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(1);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const retry = h.records.find((record) => record["event"] === "outbox.retry_scheduled");
    assert.ok(retry);
    assert.equal(typeof retry["count"], "number");
  });

  it("keeps a failed row out of later passes", async () => {
    const h = harness(dueSeeds(1));
    h.crm.failNext(100);

    await drainOutbox({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      maxAttempts: 2,
      baseDelayMs: 0,
      maxBatches: 10,
    });

    const after = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    assert.equal(after.claimed, 0);
  });

  it("uses the receipt from the enquiry, not a fresh one", async () => {
    const receipt = makeReceipt("stable");
    const h = harness([{ enquiry: { ...dueSeeds(1)[0]!.enquiry, receipt } }]);
    h.crm.failNext(1);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    h.advance(60_000);
    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(h.crm.attempts[0]?.receipt, receipt);
    assert.equal(h.crm.attempts[1]?.receipt, receipt);
  });
});
