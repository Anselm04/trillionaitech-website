import assert from "node:assert/strict";
import { test } from "node:test";

import type { CrmContact } from "../src/crm.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

test("malformed marketing answers are terminal, while either boolean permits a reply", async () => {
  const invalid: unknown[] = [undefined, null, 0, 1, "false", "true", {}];
  const h = harness([
    ...invalid.map((answer, index) => ({
      // Simulate malformed input at the store boundary, including missing data.
      enquiry: { ...makeEnquiry(index), marketingConsent: answer as boolean },
    })),
    { enquiry: makeEnquiry(21, { marketingConsent: false }) },
    { enquiry: makeEnquiry(22, { marketingConsent: true }) },
  ]);

  const result = await runOutboxBatch(h);
  assert.equal(result.consentBlocked, invalid.length);
  assert.equal(result.failed, invalid.length);
  assert.equal(result.sent, 2);
  assert.equal(result.retried, 0);
  assert.deepEqual(h.crm.attempts.map((c) => c.marketingConsent), [false, true]);
  for (const index of invalid.keys()) {
    assert.equal((await h.store.get(makeReceipt(index)))?.state, "failed");
  }
});

for (const clock of ["advancing", "behind"] as const) {
  test(`a delayed worker skips an already reclaimed second job (clock ${clock})`, async () => {
    const h = harness(dueSeeds(2));
    const started = h.now();
    const crm = {
      async upsertContact(contact: CrmContact) {
        const ack = await h.crm.upsertContact(contact);
        if (contact.receipt === makeReceipt(1)) {
          // The first call is already in flight. The next call has not begun.
          h.advance(60_001);
          await runOutboxBatch(h);
        }
        return ack;
      },
    };
    const result = await runOutboxBatch({
      ...h, crm, now: clock === "advancing" ? h.now : () => started,
    });
    assert.equal(result.claimed, 2);
    assert.equal(result.sent, 0);
    assert.equal(result.stale, 2);
    assert.deepEqual(h.crm.attempts.map((c) => c.receipt), [
      makeReceipt(1), makeReceipt(1), makeReceipt(2),
    ]);
    for (const index of [1, 2]) {
      const row = await h.store.get(makeReceipt(index));
      assert.equal(row?.state, "sent");
      assert.equal(row?.attempts, 2);
    }
  });
}

test("a claim returned at the lease deadline does not start even the first delivery", async () => {
  const h = harness(dueSeeds(1));
  const claim = h.store.claimDue.bind(h.store);
  h.store.claimDue = async (...args) => {
    const jobs = await claim(...args);
    h.advance(1_000);
    return jobs;
  };
  const result = await runOutboxBatch({ ...h, leaseMs: 1_000 });
  assert.equal(h.crm.attempts.length, 0);
  assert.equal(result.stale, 1);
  assert.equal((await h.store.get(makeReceipt(1)))?.state, "processing");
  const recovered = await runOutboxBatch(h);
  assert.equal(recovered.recovered, 1);
  assert.equal(recovered.sent, 1);
});

test("a row still processing under a newer attempt belongs to its new owner", async () => {
  const h = harness(dueSeeds(2));
  const started = h.now();
  const result = await runOutboxBatch({
    ...h,
    now: () => started,
    crm: {
      async upsertContact(contact) {
        h.advance(60_001);
        await h.store.recoverExpiredLeases(h.now());
        await h.store.claimDue(h.now(), 2, 60_000);
        return h.crm.upsertContact(contact);
      },
    },
  });
  assert.equal(result.stale, 2);
  assert.deepEqual(h.crm.attempts.map((c) => c.receipt), [makeReceipt(1)]);
  for (const index of [1, 2]) {
    const row = await h.store.get(makeReceipt(index));
    assert.equal(row?.state, "processing");
    assert.equal(row?.attempts, 2);
  }
});

test("a backwards clock stops new sends without touching remaining claims", async () => {
  const h = harness(dueSeeds(3));
  const result = await runOutboxBatch({
    ...h,
    crm: {
      async upsertContact(contact) {
        h.advance(-1);
        return h.crm.upsertContact(contact);
      },
    },
  });
  assert.equal(result.sent, 1);
  assert.equal(result.stale, 2);
  assert.equal(h.crm.attempts.length, 1);
  assert.equal((await h.store.get(makeReceipt(2)))?.state, "processing");
});

test("ownership lookup time counts against the lease", async () => {
  const h = harness(dueSeeds(2));
  const get = h.store.get.bind(h.store);
  h.store.get = async (receipt) => {
    const row = await get(receipt);
    if (receipt === makeReceipt(2)) h.advance(1_000);
    return row;
  };
  const result = await runOutboxBatch({ ...h, leaseMs: 1_000 });
  assert.equal(result.sent, 1);
  assert.equal(result.stale, 1);
  assert.equal(h.crm.attempts.length, 1);
});

test("a store with a different clock still delivers within the local lease budget", async () => {
  const h = harness(dueSeeds(2));
  const get = h.store.get.bind(h.store);
  h.store.get = async (receipt) => {
    const row = await get(receipt);
    return row && { ...row, availableAt: row.availableAt - 120_000 };
  };
  const result = await runOutboxBatch(h);
  assert.equal(result.sent, 2);
  assert.equal(result.stale, 0);
});
