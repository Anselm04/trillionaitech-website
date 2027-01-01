import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CrmContact } from "../src/crm.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeReceipt } from "./fixtures.ts";

describe("lease recovery and completion fencing", () => {
  it("recovers an expired lease and re-claims the row", async () => {
    const h = harness(dueSeeds(1));

    const first = await h.store.claimDue(h.now(), 10, 1_000);
    assert.equal(first.length, 1);

    h.advance(1_500);
    const recovered = await h.store.recoverExpiredLeases(h.now());
    assert.equal(recovered, 1);

    const second = await h.store.claimDue(h.now(), 10, 1_000);
    const job = second[0];
    assert.ok(job);
    assert.equal(job.attempt, 2);
  });

  it("does not recover a lease that is still live", async () => {
    const h = harness(dueSeeds(1));

    await h.store.claimDue(h.now(), 10, 60_000);
    h.advance(1_000);

    assert.equal(await h.store.recoverExpiredLeases(h.now()), 0);
  });

  it("rejects a completion from a worker whose lease expired", async () => {
    const h = harness(dueSeeds(1));

    const staleClaim = await h.store.claimDue(h.now(), 10, 1_000);
    const staleJob = staleClaim[0];
    assert.ok(staleJob);

    h.advance(1_500);
    await h.store.recoverExpiredLeases(h.now());
    const liveClaim = await h.store.claimDue(h.now(), 10, 1_000);
    const liveJob = liveClaim[0];
    assert.ok(liveJob);

    assert.equal(
      await h.store.markSent(staleJob.receipt, staleJob.attempt),
      false,
      "the stale worker must not be able to record delivery",
    );
    assert.equal(await h.store.markSent(liveJob.receipt, liveJob.attempt), true);
  });

  it("rejects a retry from a worker whose lease expired", async () => {
    const h = harness(dueSeeds(1));

    const staleClaim = await h.store.claimDue(h.now(), 10, 1_000);
    const staleJob = staleClaim[0];
    assert.ok(staleJob);

    h.advance(1_500);
    await h.store.recoverExpiredLeases(h.now());
    await h.store.claimDue(h.now(), 10, 1_000);

    assert.equal(
      await h.store.markRetry(staleJob.receipt, staleJob.attempt, h.now(), 5),
      "stale",
    );
  });

  it("a worker that lost its lease mid-flight does not overwrite the outcome", async () => {
    const h = harness(dueSeeds(1));
    let stolen = false;

    const crm = {
      async upsertContact(contact: CrmContact) {
        if (!stolen) {
          stolen = true;
          /* The lease expires while the CRM call is in flight, and a second
             worker takes the row. */
          h.advance(2_000);
          await h.store.recoverExpiredLeases(h.now());
          const taken = await h.store.claimDue(h.now(), 10, 60_000);
          assert.equal(taken.length, 1);
          assert.equal(taken[0]?.attempt, 2);
        }
        return h.crm.upsertContact(contact);
      },
    };

    const result = await runOutboxBatch({
      store: h.store,
      crm,
      log: h.log,
      now: h.now,
      leaseMs: 1_000,
    });

    assert.equal(result.stale, 1);
    assert.equal(result.sent, 0);

    const row = await h.store.get(makeReceipt(1));
    assert.equal(row?.state, "processing", "the live worker still owns the row");
    assert.equal(row?.attempts, 2);
    assert.ok(
      h.logs.some((record) => record["event"] === "outbox.stale_completion"),
      "the discarded outcome is reported",
    );
  });
});
