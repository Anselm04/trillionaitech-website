import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

describe("claiming", () => {
  it("claims only rows that are due", async () => {
    const due = makeEnquiry();
    const future = makeEnquiry();
    const h = harness([
      { enquiry: due },
      { enquiry: future, availableAt: 1_700_000_100_000 },
    ]);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(result.claimed, 1);
    assert.equal(result.sent, 1);
    assert.equal(h.crm.contacts.length, 1);
    assert.equal(h.crm.contacts[0]?.receipt, due.receipt);
  });

  it("bounds the batch size", async () => {
    const h = harness(dueSeeds(12));

    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      batchSize: 5,
    });

    assert.equal(result.claimed, 5);
    assert.equal(h.crm.contacts.length, 5);
  });

  it("leases a claimed row so a second worker cannot take it", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 60_000);
    const second = await h.store.claimDue(h.now(), 10, 60_000);

    assert.equal(first.length, 1);
    assert.equal(second.length, 0);
    assert.equal(first[0]?.attempt, 1);
  });

  it("mints the attempt number as the fence token", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 60_000);
    assert.equal(first[0]?.attempt, 1);

    await h.store.markRetry(first[0]!.receipt, 1, h.now(), 5);
    const second = await h.store.claimDue(h.now(), 10, 60_000);

    assert.equal(second[0]?.attempt, 2);
  });

  it("delivers each receipt exactly once across many rows", async () => {
    const h = harness(dueSeeds(6));

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now, batchSize: 100 });

    const receipts = h.crm.contacts.map((contact) => contact.receipt);
    assert.equal(receipts.length, 6);
    assert.equal(new Set(receipts).size, 6);
  });

  it("ignores a receipt with no enquiry row", async () => {
    const h = harness([{ enquiry: makeEnquiry({ receipt: makeReceipt("orphan") }) }]);
    const claimed = await h.store.claimDue(h.now(), 10, 60_000);
    assert.equal(claimed.length, 1);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    assert.equal(result.claimed, 0);
  });
});
