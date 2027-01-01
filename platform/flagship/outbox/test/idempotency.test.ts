import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { OutboxStore } from "../src/store.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

describe("receipt idempotency", () => {
  it("a replay after a lost completion leaves one contact", async () => {
    const h = harness(dueSeeds(1));
    let swallowFirstCompletion = true;

    /*
     * Simulate a crash between the CRM accepting the contact and the outbox
     * recording it: the first completion is swallowed, so the row stays
     * processing until its lease expires and the work is replayed.
     */
    const store: OutboxStore = {
      recoverExpiredLeases: (now) => h.store.recoverExpiredLeases(now),
      claimDue: (now, limit, leaseMs) => h.store.claimDue(now, limit, leaseMs),
      markSent: async (receipt, attempt) => {
        if (swallowFirstCompletion) {
          swallowFirstCompletion = false;
          return false;
        }
        return h.store.markSent(receipt, attempt);
      },
      markRetry: (receipt, attempt, nextAt, maxAttempts) =>
        h.store.markRetry(receipt, attempt, nextAt, maxAttempts),
      markFailed: (receipt, attempt) => h.store.markFailed(receipt, attempt),
      get: (receipt) => h.store.get(receipt),
    };

    const options = { store, crm: h.crm, log: h.log, now: h.now, leaseMs: 1_000 } as const;

    const first = await runOutboxBatch(options);
    assert.equal(first.sent, 0);
    assert.equal(first.stale, 1);
    assert.equal(h.crm.contacts.length, 1, "the CRM did receive the contact");

    h.advance(2_000);
    const second = await runOutboxBatch(options);
    assert.equal(second.sent, 1);

    assert.equal(h.crm.attempts.length, 2, "the work was replayed");
    assert.equal(h.crm.contacts.length, 1, "the replay collapsed onto the same contact");
  });

  it("two enquiries with different receipts make two contacts", async () => {
    const h = harness(dueSeeds(2));

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now, batchSize: 10 });

    assert.equal(h.crm.contacts.length, 2);
    assert.equal(new Set(h.crm.contacts.map((contact) => contact.receipt)).size, 2);
  });

  it("the receipt travels as the CRM idempotency key", async () => {
    const h = harness([{ enquiry: makeEnquiry(7) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const contact = h.crm.contacts[0];
    assert.ok(contact);
    assert.equal(contact.receipt, makeReceipt(7));
  });
});
