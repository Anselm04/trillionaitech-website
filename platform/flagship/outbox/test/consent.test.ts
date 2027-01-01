import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runOutboxBatch } from "../src/worker.ts";
import { harness, makeEnquiry, makeReceipt } from "./fixtures.ts";

describe("consent", () => {
  it("never delivers without reply consent", async () => {
    const h = harness([{ enquiry: makeEnquiry({ replyConsent: false }) }]);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(result.sent, 0);
    assert.equal(result.consentBlocked, 1);
    assert.equal(h.crm.attempts.length, 0, "the CRM must not be called at all");
  });

  it("marks a consent-blocked row failed, not retried", async () => {
    const receipt = makeReceipt("noconsent");
    const h = harness([{ enquiry: makeEnquiry({ receipt, replyConsent: false }) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const row = await h.store.get(receipt);
    assert.equal(row?.state, "failed");
  });

  it("does not treat marketing consent as permission to reply", async () => {
    const h = harness([
      { enquiry: makeEnquiry({ replyConsent: false, marketingConsent: true }) },
    ]);

    const result = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(result.sent, 0);
    assert.equal(h.crm.attempts.length, 0);
  });

  it("does not treat reply consent as marketing permission", async () => {
    const h = harness([{ enquiry: makeEnquiry({ replyConsent: true, marketingConsent: false }) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(h.crm.contacts.length, 1);
    assert.equal(h.crm.contacts[0]?.marketingConsent, false);
    assert.equal(h.crm.contacts[0]?.replyConsent, true);
  });

  it("carries both consents as separate fields", async () => {
    const h = harness([{ enquiry: makeEnquiry({ replyConsent: true, marketingConsent: true }) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const contact = h.crm.contacts[0];
    assert.equal(contact?.replyConsent, true);
    assert.equal(contact?.marketingConsent, true);
  });

  it("logs the block without the email or brief", async () => {
    const h = harness([{ enquiry: makeEnquiry({ replyConsent: false }) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const record = h.records.find((entry) => entry["event"] === "outbox.consent_blocked");
    assert.ok(record);
    const serialised = JSON.stringify(record);
    assert.ok(!serialised.includes("@"));
    assert.ok(!serialised.includes("Automated local"));
  });

  it("leaves a blocked row out of later passes", async () => {
    const h = harness([{ enquiry: makeEnquiry({ replyConsent: false }) }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });
    h.advance(120_000);
    const again = await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    assert.equal(again.claimed, 0);
    assert.equal(h.crm.attempts.length, 0);
  });
});
