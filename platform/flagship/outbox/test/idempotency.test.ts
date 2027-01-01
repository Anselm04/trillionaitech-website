import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { OutboxStore } from "../src/store.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

describe("receipt idempotency", () => {
  it("collapses a replay after a lost completion into one contact", async () => {
    const h = harness(dueSeeds(1));

    /*
     * Simulate a crash between the CRM call and markSent: the CRM receives the
     * contact, then the store refuses the completion, so the row is retried and
     * the CRM sees the same receipt again.
     */
    let firstCall = true;
    const lossyStore: OutboxStore = {
      recoverExpiredLeases: (now) => h.store.recoverExpiredLeases(now),
      claimDue: (now, limit, leaseMs) => h.store.claimDue(now, limit, leaseMs),
      markSent: async (receipt, attempt) => {
        if (firstCall) {
          firstCall = false;
          return false;
        }
        return h.store.markSent(receipt, attempt);
      },
      markRetry: (receipt, attempt, nextAt, maxAttempts) =>
        h.store.markRetry(receipt, attempt, nextAt, maxAttempts),
      markFailed: (receipt, attempt) => h.store.markFailed(receipt, attempt),
      get: (receipt) => h.store.get(receipt),
    };

    const first = await runOutboxBatch({
      store: lossyStore,
      crm: h.crm,
      log: h.log,
      now: h.now,
    });
    assert.equal(first.stale, 1);
    assert.equal(h.crm.attempts.length, 1);

    /* The row is still processing with a live lease; recover then retry. */
    h.advance(120_000);
    const second = await runOutboxBatch({
      store: lossyStore,
      crm: h.crm,
      log: h.log,
      now: h.now,
    });

    assert.equal(second.sent, 1);
    assert.equal(h.crm.attempts.length, 2);
    assert.equal(h.crm.contacts.length, 1, "the CRM must hold one contact, not two");
  });

  it("passes the same receipt on every attempt", async () => {
    const receipt = makeReceipt("same");
    const h = harness([{ enquiry: makeEnquiry({ receipt }) }]);
    h.crm.failNext(3);

    for (let pass = 0; pass < 4; pass += 1) {
      await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
      h.advance(120_000);
    }

    const receipts = new Set(h.crm.attempts.map((contact) => contact.receipt));
    assert.deepEqual([...receipts], [receipt]);
  });

  it("keeps distinct receipts distinct", async () => {
    const h = harness(dueSeeds(3));
    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const receipts = h.crm.contacts.map((contact) => contact.receipt);
    assert.equal(new Set(receipts).size, 3);
  });

  it("does not deliver a row twice in one pass", async () => {
    const h = harness(dueSeeds(1));
    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    const again = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(again.claimed, 0);
    assert.equal(h.crm.attempts.length, 1);
  });

  it("delivers twelve rows from four concurrent workers with no duplicate", async () => {
    const h = harness(dueSeeds(12));

    const workers = [0, 1, 2, 3].map(() =>
      runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now, batchSize: 4 }),
    );
    const results = await Promise.all(workers);

    const claimed = results.reduce((total, result) => total + result.claimed, 0);
    const sent = results.reduce((total, result) => total + result.sent, 0);
    assert.equal(claimed, 12);
    assert.equal(sent, 12);

    const receipts = h.crm.contacts.map((contact) => contact.receipt);
    assert.equal(receipts.length, 12);
    assert.equal(new Set(receipts).size, 12);
  });
});
