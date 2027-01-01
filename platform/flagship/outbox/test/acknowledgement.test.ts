import assert from "node:assert/strict";
import { it } from "node:test";
import type { CrmReceipt } from "../src/crm.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { dueSeeds, harness, makeReceipt } from "./fixtures.ts";

for (const [label, value] of Object.entries({
  missing: undefined, empty: {}, invalid: null, numeric: { contactId: 123 },
  blank: { contactId: "  " }, absent: { contactId: "" },
})) {
  it("retries a CRM acknowledgement (" + label + ") and accepts a valid retry", async () => {
    const h = harness(dueSeeds(1));
    const options = {store:h.store, log:h.log, now:h.now, maxAttempts:2, baseDelayMs:100, maxDelayMs:100};
    const first = await runOutboxBatch({
      ...options, crm: {upsertContact: async () => value as unknown as CrmReceipt},
    });
    assert.equal(first.sent, 0);
    assert.equal(first.retried, 1);
    assert.equal((await h.store.get(makeReceipt(1)))?.state, "pending");
    h.advance(200);
    const second = await runOutboxBatch({...options, crm:h.crm});
    assert.equal(second.sent, 1);
    assert.equal((await h.store.get(makeReceipt(1)))?.attempts, 2);
    assert.equal(h.crm.contacts.length, 1);
  });
}
