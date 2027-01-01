import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createSafeLogger, type LogRecord } from "../src/log.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { FICTIONAL_BRIEF, FICTIONAL_EMAIL, harness, makeEnquiry } from "./fixtures.ts";

describe("logging", () => {
  it("drops fields that are not allowlisted", () => {
    const records: LogRecord[] = [];
    const log = createSafeLogger((record) => records.push(record));

    log({ event: "outbox.sent", receipt: "r1", email: FICTIONAL_EMAIL, brief: FICTIONAL_BRIEF });

    assert.equal(records.length, 1);
    assert.deepEqual(Object.keys(records[0]!).sort(), ["event", "receipt"]);
  });

  it("drops an allowlisted field whose value looks like an email", () => {
    const records: LogRecord[] = [];
    const log = createSafeLogger((record) => records.push(record));

    log({ event: "outbox.sent", reason: FICTIONAL_EMAIL });

    assert.equal(records.length, 1);
    assert.equal(records[0]?.["reason"], undefined);
  });

  it("drops a record with no event", () => {
    const records: LogRecord[] = [];
    const log = createSafeLogger((record) => records.push(record));

    log({ receipt: "r1" } as unknown as LogRecord);

    assert.equal(records.length, 0);
  });

  it("keeps numeric fields", () => {
    const records: LogRecord[] = [];
    const log = createSafeLogger((record) => records.push(record));

    log({ event: "outbox.retry_scheduled", attempt: 2, count: 4_000 });

    assert.equal(records[0]?.["attempt"], 2);
    assert.equal(records[0]?.["count"], 4_000);
  });

  it("never writes the email or brief during a full pass", async () => {
    const h = harness([{ enquiry: makeEnquiry() }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const serialised = JSON.stringify(h.records);
    assert.ok(!serialised.includes(FICTIONAL_EMAIL));
    assert.ok(!serialised.includes("example.invalid"));
    assert.ok(!serialised.includes("Automated local"));
    assert.ok(!serialised.includes("@"));
  });

  it("never writes the email or brief during a failing pass", async () => {
    const h = harness([{ enquiry: makeEnquiry() }]);
    h.crm.failNext(10);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const serialised = JSON.stringify(h.records);
    assert.ok(!serialised.includes(FICTIONAL_EMAIL));
    assert.ok(!serialised.includes("Automated local"));
  });

  it("records one event per delivered row", async () => {
    const h = harness([{ enquiry: makeEnquiry() }, { enquiry: makeEnquiry() }]);

    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: h.now });

    const sent = h.records.filter((record) => record["event"] === "outbox.sent");
    assert.equal(sent.length, 2);
  });
});
