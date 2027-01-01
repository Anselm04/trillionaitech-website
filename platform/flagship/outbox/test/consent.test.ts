import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runOutboxBatch } from "../src/worker.ts";
import { harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

describe("consent enforcement", () => {
  it("never delivers an enquiry without reply consent", async () => {
    const h = harness([{ enquiry: makeEnquiry(1, { replyConsent: false }) }]);

    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
    });

    assert.equal(result.consentBlocked, 1);
    assert.equal(result.sent, 0);
    assert.equal(h.crm.attempts.length, 0, "the CRM was never called");

    const row = await h.store.get(makeReceipt(1));
    assert.equal(row?.state, "failed", "a consent failure is terminal, not retried");
  });

  it("marketing consent alone does not authorise delivery", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1, { replyConsent: false, marketingConsent: true }) },
    ]);

    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
    });

    assert.equal(result.consentBlocked, 1);
    assert.equal(h.crm.attempts.length, 0);
  });

  it("a blocked enquiry is never retried", async () => {
    const h = harness([{ enquiry: makeEnquiry(1, { replyConsent: false }) }]);
    const options = { store: h.store, crm: h.crm, log: h.log, now: h.now } as const;

    await runOutboxBatch(options);
    h.advance(600_000);
    const second = await runOutboxBatch(options);

    assert.equal(second.claimed, 0);
    assert.equal(h.crm.attempts.length, 0);
  });

  it("carries the two consents to the CRM as separate answers", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1, { marketingConsent: true }) },
      { enquiry: makeEnquiry(2, { marketingConsent: false }) },
    ]);

    await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      batchSize: 10,
    });

    const [optedIn, optedOut] = h.crm.contacts;
    assert.ok(optedIn);
    assert.ok(optedOut);

    assert.equal(optedIn.replyConsent, true);
    assert.equal(optedIn.marketingConsent, true);

    assert.equal(optedOut.replyConsent, true);
    assert.equal(optedOut.marketingConsent, false, "reply permission is not marketing consent");
  });

  it("delivers the product and brief the enquiry recorded", async () => {
    const h = harness([{ enquiry: makeEnquiry(1, { product: "trillionai-manager" }) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const contact = h.crm.contacts[0];
    assert.ok(contact);
    assert.equal(contact.product, "trillionai-manager");
    assert.equal(contact.receipt, makeReceipt(1));
    assert.ok(contact.brief.length >= 10);
  });
});
