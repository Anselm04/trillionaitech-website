import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PgOutboxStore, type Queryable } from "../src/pg.ts";
import { OUTBOX_SQL } from "../src/sql.ts";
import { FICTIONAL_BRIEF, FICTIONAL_EMAIL } from "./fixtures.ts";

/**
 * Adapter tests.
 *
 * These do not execute SQL. They assert the two things that can be checked
 * without a database: that the statements carry the clauses the algorithm
 * depends on, and that the adapter passes parameters in the order the
 * statements expect. Whether Postgres honours `SKIP LOCKED` and the `CASE` is
 * verified by `test/integration.test.ts` against a disposable server.
 */

type Call = { text: string; params: readonly unknown[] };

function recorder(rowsFor: (text: string) => readonly unknown[] = () => []): {
  query: Queryable;
  calls: Call[];
} {
  const calls: Call[] = [];
  const query: Queryable = async <Row>(text: string, params: readonly unknown[]) => {
    calls.push({ text, params });
    return { rows: rowsFor(text) as readonly Row[] };
  };
  return { query, calls };
}

describe("SQL contract", () => {
  it("claims with FOR UPDATE SKIP LOCKED", () => {
    assert.match(OUTBOX_SQL.claimDue, /FOR UPDATE SKIP LOCKED/);
  });

  it("claims only pending rows that are due", () => {
    assert.match(OUTBOX_SQL.claimDue, /state = 'pending'/);
    assert.match(OUTBOX_SQL.claimDue, /available_at <= now\(\)/);
  });

  it("increments attempts on claim", () => {
    assert.match(OUTBOX_SQL.claimDue, /attempts = o\.attempts \+ 1/);
  });

  it("fences every completion on state and attempts", () => {
    for (const statement of [OUTBOX_SQL.markSent, OUTBOX_SQL.markRetry, OUTBOX_SQL.markFailed]) {
      assert.match(statement, /state = 'processing'/);
      assert.match(statement, /attempts = \$2/);
    }
  });

  it("fails a retry once the attempt limit is reached", () => {
    assert.match(OUTBOX_SQL.markRetry, /attempts >= \$3 THEN 'failed'/);
  });

  it("recovers only expired processing leases", () => {
    assert.match(OUTBOX_SQL.recoverExpiredLeases, /state = 'processing'/);
    assert.match(OUTBOX_SQL.recoverExpiredLeases, /available_at <= now\(\)/);
  });

  it("never deletes a row", () => {
    for (const statement of Object.values(OUTBOX_SQL)) {
      assert.ok(!/\bDELETE\b/i.test(statement), "the outbox must not delete rows");
    }
  });

  it("loads enquiries by receipt array", () => {
    assert.match(OUTBOX_SQL.loadEnquiries, /receipt = ANY\(\$1::uuid\[\]\)/);
  });
});

describe("adapter parameter order", () => {
  it("passes limit then lease to claimDue", async () => {
    const { query, calls } = recorder();
    const store = new PgOutboxStore(query);

    await store.claimDue(0, 7, 60_000);

    assert.equal(calls[0]?.text, OUTBOX_SQL.claimDue);
    assert.deepEqual(calls[0]?.params, [7, 60_000]);
  });

  it("passes receipt then attempt to markSent", async () => {
    const { query, calls } = recorder();
    const store = new PgOutboxStore(query);

    await store.markSent("receipt-1", 3);

    assert.equal(calls[0]?.text, OUTBOX_SQL.markSent);
    assert.deepEqual(calls[0]?.params, ["receipt-1", 3]);
  });

  it("passes receipt, attempt, maxAttempts then nextAt to markRetry", async () => {
    const { query, calls } = recorder();
    const store = new PgOutboxStore(query);
    const nextAt = Date.UTC(2027, 0, 1, 0, 0, 0);

    await store.markRetry("receipt-1", 2, nextAt, 5);

    assert.equal(calls[0]?.text, OUTBOX_SQL.markRetry);
    assert.deepEqual(calls[0]?.params, ["receipt-1", 2, 5, new Date(nextAt).toISOString()]);
  });

  it("passes receipt then attempt to markFailed", async () => {
    const { query, calls } = recorder();
    const store = new PgOutboxStore(query);

    await store.markFailed("receipt-1", 1);

    assert.equal(calls[0]?.text, OUTBOX_SQL.markFailed);
    assert.deepEqual(calls[0]?.params, ["receipt-1", 1]);
  });

  it("counts recovered rows from the returning clause", async () => {
    const { query } = recorder(() => [{ receipt: "a" }, { receipt: "b" }]);
    const store = new PgOutboxStore(query);

    assert.equal(await store.recoverExpiredLeases(0), 2);
  });

  it("maps a sent row to true and an empty result to false", async () => {
    const accepted = new PgOutboxStore(recorder(() => [{ receipt: "a" }]).query);
    const rejected = new PgOutboxStore(recorder(() => []).query);

    assert.equal(await accepted.markSent("a", 1), true);
    assert.equal(await rejected.markSent("a", 1), false);
  });

  it("maps a retry state to the outcome union", async () => {
    const retried = new PgOutboxStore(recorder(() => [{ state: "pending" }]).query);
    const failed = new PgOutboxStore(recorder(() => [{ state: "failed" }]).query);
    const stale = new PgOutboxStore(recorder(() => []).query);

    assert.equal(await retried.markRetry("a", 1, 0, 5), "retried");
    assert.equal(await failed.markRetry("a", 1, 0, 5), "failed");
    assert.equal(await stale.markRetry("a", 1, 0, 5), "stale");
  });

  it("joins claimed receipts to their enquiries", async () => {
    const { query, calls } = recorder((text) => {
      if (text === OUTBOX_SQL.claimDue) return [{ receipt: "r1", attempts: 1 }];
      if (text === OUTBOX_SQL.loadEnquiries) {
        return [
          {
            receipt: "r1",
            request_id: "req-1",
            product: "appforge",
            email: FICTIONAL_EMAIL,
            brief: FICTIONAL_BRIEF,
            reply_consent: true,
            marketing_consent: false,
            received_at: "2027-01-01T00:00:00.000Z",
          },
        ];
      }
      return [];
    });
    const store = new PgOutboxStore(query);

    const jobs = await store.claimDue(0, 10, 60_000);

    assert.equal(jobs.length, 1);
    assert.equal(jobs[0]?.receipt, "r1");
    assert.equal(jobs[0]?.attempt, 1);
    assert.equal(jobs[0]?.enquiry.email, FICTIONAL_EMAIL);
    assert.equal(jobs[0]?.enquiry.replyConsent, true);
    assert.equal(jobs[0]?.enquiry.receivedAt, Date.UTC(2027, 0, 1));
    assert.deepEqual(calls[1]?.params, [["r1"]]);
  });

  it("skips a claimed receipt with no enquiry row", async () => {
    const { query } = recorder((text) => {
      if (text === OUTBOX_SQL.claimDue) return [{ receipt: "r1", attempts: 1 }];
      return [];
    });
    const store = new PgOutboxStore(query);

    assert.deepEqual(await store.claimDue(0, 10, 60_000), []);
  });

  it("does not load enquiries when nothing was claimed", async () => {
    const { query, calls } = recorder(() => []);
    const store = new PgOutboxStore(query);

    await store.claimDue(0, 10, 60_000);

    assert.equal(calls.length, 1);
  });
});
