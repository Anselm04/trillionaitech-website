import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

describe("claiming", () => {
  it("claims only rows whose available_at has arrived", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1) },
      { enquiry: makeEnquiry(2), availableAt: Date.UTC(2027, 0, 1, 0, 5) },
    ]);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(result.claimed, 1);
    assert.equal(h.crm.contacts.length, 1);
    assert.equal(h.crm.contacts[0]?.receipt, makeReceipt(1));
  });

  it("four concurrent workers claim disjoint rows and deliver each once", async () => {
    const h = harness(dueSeeds(12));
    const options = {
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      batchSize: 5,
    } as const;

    const results = await Promise.all([
      runOutboxBatch(options),
      runOutboxBatch(options),
      runOutboxBatch(options),
      runOutboxBatch(options),
    ]);

    const claimed = results.reduce((sum, result) => sum + result.claimed, 0);
    const sent = results.reduce((sum, result) => sum + result.sent, 0);
    const receipts = h.crm.contacts.map((contact) => contact.receipt);

    assert.equal(claimed, 12);
    assert.equal(sent, 12);
    assert.equal(receipts.length, 12);
    assert.equal(new Set(receipts).size, 12, "no receipt was delivered twice");
  });

  it("a claimed row is not claimable again while its lease holds", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 60_000);
    const second = await h.store.claimDue(h.now(), 10, 60_000);

    assert.equal(first.length, 1);
    assert.equal(second.length, 0);
  });

  it("claim increments attempts and returns the fence token", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 1_000);
    const firstJob = first[0];
    assert.ok(firstJob);
    assert.equal(firstJob.attempt, 1);

    h.advance(2_000);
    await h.store.recoverExpiredLeases(h.now());

    const second = await h.store.claimDue(h.now(), 10, 1_000);
    const secondJob = second[0];
    assert.ok(secondJob);
    assert.equal(secondJob.receipt, firstJob.receipt);
    assert.equal(secondJob.attempt, 2);
  });

  it("claim never exceeds the batch size", async () => {
    const h = harness(dueSeeds(9));

    const claimed = await h.store.claimDue(h.now(), 4, 60_000);

    assert.equal(claimed.length, 4);
  });
});
