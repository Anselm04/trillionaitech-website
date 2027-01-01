/**
 * Acknowledgement shape tests for the outbox worker.
 *
 * The CRM is moving from `{ contactId }` to `{ recordId, receipt }`: the
 * destination now names the record it wrote *and* the receipt it wrote it
 * under, so the worker can check the acknowledgement belongs to the job it
 * claimed. The legacy `{ contactId }` shape stays valid while destinations are
 * migrated.
 *
 * These tests pin the rules the worker must apply before it may call
 * `markSent`:
 *
 *   - a new-shape acknowledgement is usable only when `recordId` is a nonblank
 *     string and `receipt` is exactly the claimed job's receipt;
 *   - an acknowledgement naming another job's receipt settles nothing — not the
 *     claimed job, and not the job whose receipt it names;
 *   - a legacy `{ contactId }` acknowledgement is still accepted;
 *   - an object carrying both `contactId` and `recordId` is ambiguous and is
 *     rejected rather than guessed at;
 *   - every rejected acknowledgement goes down the ordinary bounded retry path,
 *     and the retry that follows a lost response collapses onto the one record
 *     the CRM keyed by the receipt.
 *
 * Every test is offline: the CRM is an injected stub, time is injected, and the
 * fixtures use `example.invalid` addresses. Nothing here opens a socket.
 *
 * Written against main before the worker change lands, so the new-shape
 * expectations fail until the worker is wired. They are meant to.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CrmContact, CrmGateway, CrmReceipt } from "../src/crm.ts";
import { runOutboxBatch } from "../src/worker.ts";
import {
  FICTIONAL_BRIEF,
  FICTIONAL_EMAIL,
  dueSeeds,
  harness,
  makeReceipt,
} from "./fixtures.ts";

const JOB_RECEIPT = makeReceipt(1);
const OTHER_RECEIPT = makeReceipt(2);

type ScriptedCrm = {
  readonly crm: CrmGateway;
  readonly calls: CrmContact[];
};

/**
 * A CRM stub that answers each call with the next scripted acknowledgement.
 *
 * The last entry repeats, so a retry after a rejected acknowledgement can be
 * given a valid answer without scripting the exact number of calls.
 */
function scriptedCrm(...acks: readonly unknown[]): ScriptedCrm {
  const calls: CrmContact[] = [];
  let index = 0;
  return {
    calls,
    crm: {
      async upsertContact(contact: CrmContact): Promise<CrmReceipt> {
        calls.push(contact);
        const ack = acks[Math.min(index, acks.length - 1)];
        index += 1;
        return ack as unknown as CrmReceipt;
      },
    },
  };
}

const RETRY_ACK = { recordId: "rec_retry", receipt: JOB_RECEIPT };

/**
 * Assert the full reject-then-retry contract for one invalid acknowledgement:
 * the first pass must not settle the row, the row must be rescheduled, and a
 * valid acknowledgement on the retry must complete the delivery.
 */
async function expectRejectedThenAccepted(label: string, ack: unknown): Promise<void> {
  const h = harness(dueSeeds(1));
  const scripted = scriptedCrm(ack, RETRY_ACK);
  const options = {
    store: h.store,
    crm: scripted.crm,
    log: h.log,
    now: h.now,
    maxAttempts: 2,
    baseDelayMs: 100,
    maxDelayMs: 100,
  } as const;

  const first = await runOutboxBatch(options);
  assert.equal(first.sent, 0, `${label}: an invalid acknowledgement must not count as sent`);
  assert.equal(first.retried, 1, `${label}: the row must be rescheduled for retry`);
  assert.equal(first.failed, 0, `${label}: an invalid acknowledgement is not terminal`);

  const afterFirst = await h.store.get(JOB_RECEIPT);
  assert.ok(afterFirst, `${label}: the row still exists`);
  assert.equal(afterFirst.state, "pending", `${label}: the row is pending again`);
  assert.equal(afterFirst.attempts, 1, `${label}: the attempt was consumed`);

  h.advance(200);
  const second = await runOutboxBatch(options);
  assert.equal(second.sent, 1, `${label}: a valid retry completes the delivery`);
  assert.equal(scripted.calls.length, 2, `${label}: the work was replayed exactly once`);

  const afterSecond = await h.store.get(JOB_RECEIPT);
  assert.ok(afterSecond, `${label}: the row still exists`);
  assert.equal(afterSecond.state, "sent", `${label}: the retry settled the row`);
  assert.equal(afterSecond.attempts, 2, `${label}: the retry was the second attempt`);
}

/* ------------------------------------------------------- accepted shapes */

describe("accepted acknowledgement shapes", () => {
  it("accepts a nonblank recordId whose receipt matches the claimed job", async () => {
    const h = harness(dueSeeds(1));
    const scripted = scriptedCrm({ recordId: "rec_1", receipt: JOB_RECEIPT });

    const result = await runOutboxBatch({
      store: h.store,
      crm: scripted.crm,
      log: h.log,
      now: h.now,
    });

    assert.equal(result.sent, 1, "a matching record acknowledgement is a delivery");
    assert.equal(result.retried, 0, "a matching acknowledgement must not be retried");
    assert.equal(scripted.calls.length, 1, "the CRM was called once");

    const row = await h.store.get(JOB_RECEIPT);
    assert.ok(row);
    assert.equal(row.state, "sent");
    assert.equal(row.attempts, 1);
  });

  it("keeps the legacy {contactId} acknowledgement valid", async () => {
    const h = harness(dueSeeds(1));
    const scripted = scriptedCrm({ contactId: "contact_1" });

    const result = await runOutboxBatch({
      store: h.store,
      crm: scripted.crm,
      log: h.log,
      now: h.now,
    });

    assert.equal(result.sent, 1, "the legacy acknowledgement still settles the row");
    assert.equal(result.retried, 0, "the legacy acknowledgement must not be retried");

    const row = await h.store.get(JOB_RECEIPT);
    assert.ok(row);
    assert.equal(row.state, "sent");
    assert.equal(row.attempts, 1);
  });
});

/* ------------------------------------------------------- rejected shapes */

const INVALID_ACKNOWLEDGEMENTS: ReadonlyArray<readonly [string, unknown]> = [
  ["recordId missing", { receipt: JOB_RECEIPT }],
  ["recordId empty", { recordId: "", receipt: JOB_RECEIPT }],
  ["recordId blank", { recordId: "   ", receipt: JOB_RECEIPT }],
  ["recordId not a string", { recordId: 42, receipt: JOB_RECEIPT }],
  ["recordId null", { recordId: null, receipt: JOB_RECEIPT }],
  ["receipt missing", { recordId: "rec_1" }],
  ["receipt empty", { recordId: "rec_1", receipt: "" }],
  ["receipt blank", { recordId: "rec_1", receipt: "   " }],
  ["receipt not a string", { recordId: "rec_1", receipt: 1 }],
  ["receipt for another job", { recordId: "rec_1", receipt: OTHER_RECEIPT }],
  ["receipt padded with whitespace", { recordId: "rec_1", receipt: ` ${JOB_RECEIPT} ` }],
  ["mixed contactId and recordId", { contactId: "contact_1", recordId: "rec_1", receipt: JOB_RECEIPT }],
  ["mixed contactId and recordId without receipt", { contactId: "contact_1", recordId: "rec_1" }],
  ["mixed with blank recordId", { contactId: "contact_1", recordId: "  ", receipt: JOB_RECEIPT }],
  ["bare string", "rec_1"],
  ["array", []],
];

describe("invalid acknowledgements are rejected and retried", () => {
  for (const [label, ack] of INVALID_ACKNOWLEDGEMENTS) {
    it(`rejects ${label}`, async () => {
      await expectRejectedThenAccepted(label, ack);
    });
  }
});

/* ------------------------------------------------------- receipt scoping */

describe("receipt scoping", () => {
  it("does not let an acknowledgement for another receipt settle a job", async () => {
    const h = harness(dueSeeds(2));
    const scripted = scriptedCrm(
      /* Job 1 is handed job 2's receipt: it must not be accepted. */
      { recordId: "rec_other", receipt: OTHER_RECEIPT },
      /* Job 2 is handed its own receipt: it must be accepted. */
      { recordId: "rec_own", receipt: OTHER_RECEIPT },
    );

    const result = await runOutboxBatch({
      store: h.store,
      crm: scripted.crm,
      log: h.log,
      now: h.now,
      batchSize: 10,
    });

    assert.equal(result.sent, 1, "only the job whose receipt matched was settled");
    assert.equal(result.retried, 1, "the job handed another receipt was rescheduled");

    const first = await h.store.get(JOB_RECEIPT);
    const second = await h.store.get(OTHER_RECEIPT);
    assert.ok(first, "job 1 still exists");
    assert.ok(second, "job 2 still exists");
    assert.equal(first.state, "pending", "job 1 was not settled by job 2's receipt");
    assert.equal(second.state, "sent", "job 2 was settled by its own receipt");
  });
});

/* ------------------------------------------- response loss after recording */

type StoredRecord = { readonly recordId: string; readonly receipt: string };

/**
 * A CRM stub that records by receipt, like a destination keyed on the receipt
 * idempotency key, and can lose its response after the record is written.
 */
class RecordingCrm implements CrmGateway {
  readonly records = new Map<string, StoredRecord>();
  readonly calls: CrmContact[] = [];
  readonly returned: string[] = [];
  loseNextResponse = false;
  #next = 1;

  async upsertContact(contact: CrmContact): Promise<CrmReceipt> {
    this.calls.push(contact);
    let record = this.records.get(contact.receipt);
    if (record === undefined) {
      record = { recordId: `rec_${this.#next}`, receipt: contact.receipt };
      this.#next += 1;
      this.records.set(contact.receipt, record);
    }
    if (this.loseNextResponse) {
      this.loseNextResponse = false;
      throw new Error("response_lost_after_record");
    }
    this.returned.push(record.recordId);
    return record as unknown as CrmReceipt;
  }
}

describe("response loss after recording", () => {
  it("collapses the retry onto one record keyed by receipt and logs no visitor data", async () => {
    const h = harness(dueSeeds(1));
    const crm = new RecordingCrm();
    crm.loseNextResponse = true;

    const options = {
      store: h.store,
      crm,
      log: h.log,
      now: h.now,
      maxAttempts: 3,
      baseDelayMs: 100,
      maxDelayMs: 100,
    } as const;

    const first = await runOutboxBatch(options);
    assert.equal(first.sent, 0, "a lost response is not a confirmed delivery");
    assert.equal(first.retried, 1, "the row is rescheduled");
    assert.equal(crm.records.size, 1, "the CRM recorded the contact before the response was lost");
    assert.equal(crm.returned.length, 0, "nothing was acknowledged on the first attempt");

    h.advance(200);
    const second = await runOutboxBatch(options);
    assert.equal(second.sent, 1, "the retry is acknowledged");
    assert.equal(crm.calls.length, 2, "the work was replayed exactly once");
    assert.equal(crm.records.size, 1, "the retry reused the record keyed by the receipt");
    assert.deepEqual([...crm.records.keys()], [JOB_RECEIPT], "one record, keyed by the receipt");
    assert.deepEqual(crm.returned, ["rec_1"], "the same record was acknowledged on the retry");

    const row = await h.store.get(JOB_RECEIPT);
    assert.ok(row);
    assert.equal(row.state, "sent");
    assert.equal(row.attempts, 2);

    const serialised = JSON.stringify(h.logs);
    assert.ok(!serialised.includes(FICTIONAL_EMAIL), "no email address in any log record");
    assert.ok(!serialised.includes("example.invalid"), "no email domain in any log record");
    assert.ok(!serialised.includes(FICTIONAL_BRIEF), "no brief text in any log record");
    assert.ok(!serialised.includes("Fictional"), "no brief text in any log record");
  });
});
