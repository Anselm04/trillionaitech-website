import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createSafeLogger, type LogRecord } from "../src/log.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { FICTIONAL_BRIEF, FICTIONAL_EMAIL, harness, makeEnquiry } from "./fixtures.ts";

describe("logging", () => {
  it("no log record carries the visitor's email or brief", async () => {
    const h = harness([
      { enquiry: makeEnquiry(1) },
      { enquiry: makeEnquiry(2) },
      { enquiry: makeEnquiry(3, { replyConsent: false }) },
    ]);
    h.crm.failNext(1);
    const options = {
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: h.now,
      batchSize: 10,
    } as const;

    /* Exercise the success, retry and consent-blocked paths in one run. */
    await runOutboxBatch(options);
    h.advance(10_000);
    await runOutboxBatch(options);

    assert.ok(h.logs.length > 0, "the worker logged something");

    const serialised = JSON.stringify(h.logs);
    assert.equal(serialised.includes(FICTIONAL_EMAIL), false, "email leaked");
    assert.equal(serialised.includes("example.invalid"), false, "email domain leaked");
    assert.equal(serialised.includes(FICTIONAL_BRIEF), false, "brief leaked");
    assert.equal(serialised.includes("Automated outbox"), false, "brief fragment leaked");
  });

  it("the safe logger drops fields it does not allow", () => {
    const seen: LogRecord[] = [];
    const log = createSafeLogger((record) => {
      seen.push(record);
    });

    log({
      event: "test",
      receipt: "abc",
      attempt: 1,
      email: FICTIONAL_EMAIL,
      brief: FICTIONAL_BRIEF,
    });

    assert.equal(seen.length, 1);
    assert.deepEqual(seen[0], { event: "test", receipt: "abc", attempt: 1 });
  });

  it("the safe logger drops an email that arrives in an allowed field", () => {
    const seen: LogRecord[] = [];
    const log = createSafeLogger((record) => {
      seen.push(record);
    });

    log({ event: "test", reason: FICTIONAL_EMAIL });

    assert.equal(seen.length, 1);
    assert.deepEqual(seen[0], { event: "test" });
  });

  it("every record names an event", async () => {
    const h = harness([{ enquiry: makeEnquiry(1) }]);
    h.crm.failNext(1);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    for (const record of h.logs) {
      assert.equal(typeof record["event"], "string");
      assert.ok(record["event"].length > 0);
    }
  });
});
