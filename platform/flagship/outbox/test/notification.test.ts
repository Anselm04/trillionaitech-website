import assert from "node:assert/strict";
import { test } from "node:test";
import { runOutboxBatch, type InternalAlert } from "../src/worker.ts";
import { dueSeeds, harness, makeEnquiry, makeReceipt } from "./fixtures.ts";
import { address, enquiries, rehearseDelivery } from "./isolated-delivery.ts";

const receipt = makeReceipt(1);
const ack = { recordId: "record-1", receipt };
const crm = { upsertContact: async () => ack };
const accepted = { notificationId: "notice-1", receipt };

test("a CRM-only restart skips a missing alert without blocking unrelated work", async () => {
  for (const failure of ["crm", "alert"]) {
    const h = harness(dueSeeds(2));
    const first = await runOutboxBatch({
      ...h, batchSize: 1, crm: { async upsertContact() {
        if (failure === "crm") throw new Error("lost CRM response");
        return ack;
      } },
      notifyInternal: async () => { throw new Error("inbox offline"); },
    });
    assert.equal(first.retried, 1);
    h.advance(2_000);
    const legacy = await runOutboxBatch(h);
    assert.equal(legacy.claimed, 1);
    assert.equal(legacy.sent, 1);
    assert.deepEqual(h.crm.attempts.map(c => c.receipt), [makeReceipt(2)]);
    assert.equal((await h.store.get(receipt))?.attempts, 1);
    assert.equal((await h.store.get(receipt))?.state, "pending");
    let alerts = 0;
    const restored = await runOutboxBatch({
      ...h, crm, notifyInternal: async () => { alerts++; return accepted; },
    });
    assert.equal(restored.sent, 1);
    assert.equal(alerts, 1);
    assert.equal((await h.store.get(receipt))?.attempts, 2);
  }
});

test("a crash after an alert claim preserves the obligation across lease recovery", async () => {
  const h = harness(dueSeeds(1));
  await h.store.claimDue(h.now(), 1, 1000, [], true);
  assert.equal(await h.store.markSent(receipt, 1), false);
  h.advance(1001);
  const legacy = await runOutboxBatch({ ...h, maxAttempts: 1 });
  assert.equal(legacy.claimed, 0);
  assert.equal(legacy.recovered, 0);
  assert.equal(h.crm.attempts.length, 0);
  const restored = await runOutboxBatch({
    ...h, crm, notifyInternal: async () => accepted,
  });
  assert.equal(restored.recovered, 1);
  assert.equal(restored.sent, 1);
  assert.equal(await h.store.markSent(receipt, 1, true), false);
});

test("require a confirmed record before dispatching an internal alert", async () => {
  for (const invalid of [
    { contactId: "legacy" }, { ...ack, receipt: makeReceipt(2) },
    { ...ack, recordId: "\u0000" }, { ...ack, success: false },
  ]) {
    const h = harness(dueSeeds(1));
    let calls = 0;
    const result = await runOutboxBatch({
      ...h, crm: { upsertContact: async () => invalid },
      notifyInternal: async () => { calls++; return accepted; },
    });
    assert.equal(calls, 0);
    assert.equal(result.retried, 1);
    assert.equal(result.sent, 0);
  }
});

test("unconfirmed alerts keep the job pending until one matching acknowledgement", async () => {
  for (const invalid of [
    undefined, null, {}, { ...accepted, receipt: makeReceipt(2) },
    { ...accepted, notificationId: "  " }, { ...accepted, notificationId: "\u200b" },
    { ...accepted, success: false }, { ...accepted, error: "denied" },
    { ...accepted, recordId: "ambiguous" },
  ]) {
    const h = harness(dueSeeds(1));
    const alerts: InternalAlert[] = [];
    const options = {
      ...h, crm,
      notifyInternal: async (alert: InternalAlert) => {
        alerts.push(alert);
        return alerts.length === 1 ? invalid as typeof accepted : accepted;
      },
    };
    const first = await runOutboxBatch(options);
    assert.equal(first.retried, 1);
    assert.equal(first.sent, 0);
    assert.equal((await h.store.get(receipt))?.state, "pending");
    h.advance(2000);
    assert.equal((await runOutboxBatch(options)).sent, 1);
    assert.equal((await runOutboxBatch(options)).claimed, 0);
    const expected = { receipt, subject: "appforge", replyConsent: true, marketingConsent: false };
    assert.deepEqual(alerts, [expected, expected]);
  }
});

test("a failing internal gateway exhausts the retry budget without leaking its error", async () => {
  const h = harness(dueSeeds(1));
  const result = await runOutboxBatch({
    ...h, crm, maxAttempts: 1,
    notifyInternal: async () => { throw new Error("private notification detail"); },
  });
  assert.equal(result.failed, 1);
  assert.equal((await h.store.get(receipt))?.state, "failed");
  assert.doesNotMatch(JSON.stringify(h.logs), /private notification detail/);
});

test("a late CRM response cannot start an alert after expiry, clock reversal or takeover", async () => {
  for (const failure of ["expired", "backwards", "reclaimed"]) {
    const h = harness(dueSeeds(1));
    let calls = 0;
    const result = await runOutboxBatch({
      ...h, leaseMs: 1000,
      crm: {
        async upsertContact() {
          if (failure === "reclaimed") {
            // A successor recovered the row while this worker's clock stayed put.
            await h.store.recoverExpiredLeases(h.now() + 1001, 5, true);
            const [successor] = await h.store.claimDue(h.now() + 1001, 1, 1000, [], true);
            assert.equal(successor?.attempt, 2);
          } else {
            h.advance(failure === "expired" ? 1000 : -1);
          }
          return ack;
        },
      },
      notifyInternal: async () => { calls++; return accepted; },
    });
    assert.equal(calls, 0);
    assert.equal(result.stale, 1);
    assert.equal((await h.store.get(receipt))?.state, "processing");
  }
});

test("local CRM and inbox retain one record and one notice per receipt across both lost responses", async t => {
  const seeds = enquiries.map((e, i) => ({
    enquiry: makeEnquiry(i + 1, { ...e, email: address }),
  }));
  const h = harness(seeds);
  await rehearseDelivery(t, seeds.map(s => s.enquiry.receipt), () => h.store, h.now,
    async () => { h.advance(60_000); });
});

test("slow healthy CRM and inbox calls cannot exhaust attempts for queued neighbours", async () => {
  const seeds = dueSeeds(20);
  const h = harness(seeds);
  const records: string[] = [];
  const notices: string[] = [];
  const sent: number[] = [];
  for (let pass = 0; pass < 6; pass++) {
    const result = await runOutboxBatch({
      ...h,
      crm: { async upsertContact({ receipt }) {
        records.push(receipt);
        h.advance(7500);
        return { recordId: "row-" + receipt, receipt };
      } },
      notifyInternal: async ({ receipt }) => {
        notices.push(receipt);
        h.advance(10_000);
        return { notificationId: "alert-" + receipt, receipt };
      },
    });
    sent.push(result.sent);
    h.advance(60_001);
  }
  assert.deepEqual(sent, [20, 0, 0, 0, 0, 0]);
  const expected = seeds.map(s => s.enquiry.receipt);
  assert.deepEqual(records, expected);
  assert.deepEqual(notices, expected);
  for (const id of expected) {
    const row = await h.store.get(id);
    assert.ok(row);
    assert.equal(row.state, "sent");
    assert.equal(row.attempts, 1);
  }
});

test("a due retry remains available for the next pass without consuming a second attempt", async () => {
  const h = harness(dueSeeds(2));
  const records: string[] = [];
  const first = await runOutboxBatch({
    ...h,
    crm: { async upsertContact({ receipt }) {
      records.push(receipt);
      return { recordId: "row-" + receipt, receipt };
    } },
    notifyInternal: async ({ receipt: id }) => {
      if (id === receipt) throw new Error("unconfirmed");
      h.advance(10_000);
      return { notificationId: "alert-" + id, receipt: id };
    },
  });
  assert.deepEqual(records, [receipt, makeReceipt(2)]);
  assert.equal(first.claimed, 2);
  assert.equal(first.sent, 1);
  assert.equal(first.retried, 1);
  assert.equal((await h.store.get(receipt))?.attempts, 1);
  const second = await runOutboxBatch({ ...h, crm, notifyInternal: async () => accepted });
  assert.equal(second.claimed, 1);
  assert.equal(second.sent, 1);
});
