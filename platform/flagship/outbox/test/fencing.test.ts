import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CrmContact } from "../src/crm.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeReceipt } from "./fixtures.ts";

describe("lease recovery and completion fencing", () => {
  it("returns an expired lease to the queue", async () => {
    const h = harness(dueSeeds(1));
    await h.store.claimDue(h.now(), 10, 1_000);

    h.advance(2_000);
    const recovered = await h.store.recoverExpiredLeases(h.now());

    assert.equal(recovered, 1);
    const row = await h.store.get(h.crm.attempts[0]?.receipt ?? "");
    assert.equal(row?.state, "pending");
  });

  it("leaves a live lease alone", async () => {
    const h = harness(dueSeeds(1));
    await h.store.claimDue(h.now(), 10, 60_000);

    const recovered = await h.store.recoverExpiredLeases(h.now());
    assert.equal(recovered, 0);
  });

  it("rejects a stale markSent", async () => {
    const h = harness(dueSeeds(1));
    const [job] = await h.store.claimDue(h.now(), 10, 60_000);

    const accepted = await h.store.markSent(job!.receipt, job!.attempt + 1);
    assert.equal(accepted, false);

    const row = await h.store.get(job!.receipt);
    assert.equal(row?.state, "processing");
  });

  it("rejects a stale markRetry", async () => {
    const h = harness(dueSeeds(1));
    const [job] = await h.store.claimDue(h.now(), 10, 60_000);

    const outcome = await h.store.markRetry(job!.receipt, job!.attempt + 1, h.now(), 5);
    assert.equal(outcome, "stale");
  });

  it("rejects a stale markFailed", async () => {
    const h = harness(dueSeeds(1));
    const [job] = await h.store.claimDue(h.now(), 10, 60_000);

    const accepted = await h.store.markFailed(job!.receipt, job!.attempt + 1);
    assert.equal(accepted, false);
  });

  it("recovers a lease abandoned mid-flight and lets the next worker finish", async () => {
    const h = harness(dueSeeds(1));
    const receipt = (await h.store.get("")) === undefined ? undefined : undefined;
    assert.equal(receipt, undefined);

    /* Worker A claims with a short lease, then stalls before completing. */
    const [jobA] = await h.store.claimDue(h.now(), 10, 1_000);
    assert.ok(jobA);

    /* The lease expires. Worker B recovers and claims the same row. */
    h.advance(2_000);
    const recovered = await h.store.recoverExpiredLeases(h.now());
    assert.equal(recovered, 1);
    const [jobB] = await h.store.claimDue(h.now(), 10, 60_000);
    assert.ok(jobB);
    assert.equal(jobB.receipt, jobA.receipt);
    assert.equal(jobB.attempt, jobA.attempt + 1);

    /* Worker B completes. */
    assert.equal(await h.store.markSent(jobB.receipt, jobB.attempt), true);

    /* Worker A wakes up and tries to complete with its now-stale token. */
    assert.equal(await h.store.markSent(jobA.receipt, jobA.attempt), false);
    assert.equal(await h.store.markRetry(jobA.receipt, jobA.attempt, h.now(), 5), "stale");

    const row = await h.store.get(jobA.receipt);
    assert.equal(row?.state, "sent");
  });

  it("counts a mid-flight lease loss as stale, not sent", async () => {
    const h = harness(dueSeeds(1));
    const receipt = makeReceipt("midflight");
    const seed = { enquiry: { ...dueSeeds(1)[0]!.enquiry, receipt } };
    const h2 = harness([seed]);

    /* Steal the lease while the CRM call is in flight. */
    const crm = {
      async upsertContact(_contact: CrmContact) {
        await h2.store.recoverExpiredLeases(h2.now() + 120_000);
        await h2.store.claimDue(h2.now() + 120_000, 10, 60_000);
        return { contactId: "contact_stolen" };
      },
    };

    const result = await runOutboxBatch({
      store: h2.store,
      crm,
      log: h2.log,
      now: h2.now,
      leaseMs: 1_000,
    });

    assert.equal(result.sent, 0);
    assert.equal(result.stale, 1);
    assert.ok(h2.records.some((record) => record["event"] === "outbox.stale_completion"));
    assert.equal(h.records.length, 0);
  });

  it("reports recovered leases in the batch result", async () => {
    const h = harness(dueSeeds(2));
    await h.store.claimDue(h.now(), 10, 1_000);
    h.advance(2_000);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    assert.equal(result.recovered, 2);
    assert.equal(result.sent, 2);
  });
});
