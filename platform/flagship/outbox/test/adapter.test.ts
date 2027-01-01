import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PgOutboxStore, type Queryable } from "../src/pg.ts";
import { OUTBOX_SQL } from "../src/sql.ts";
import { FICTIONAL_BRIEF, FICTIONAL_EMAIL } from "./fixtures.ts";

/**
 * Adapter contract tests.
 *
 * A recording `query` proves the adapter sends the right parameters in the right
 * order — the defect class that silently corrupts a claim (`limit` and `leaseMs`
 * swapped, for example). It does not execute SQL; see README "What is verified".
 */

type Call = { readonly text: string; readonly params: readonly unknown[] };

function recordingQuery(
  respond: (text: string) => readonly unknown[],
): { readonly query: Queryable; readonly calls: Call[] } {
  const calls: Call[] = [];
  const query: Queryable = async <Row>(
    text: string,
    params: readonly unknown[],
  ): Promise<{ readonly rows: readonly Row[] }> => {
    calls.push({ text, params });
    return { rows: respond(text) as readonly Row[] };
  };
  return { query, calls };
}

const enquiryRow = {
  receipt: "00000000-0000-4000-8000-000000000001",
  request_id: "00000000-0000-4000-8000-000000009001",
  product: "appforge",
  email: FICTIONAL_EMAIL,
  brief: FICTIONAL_BRIEF,
  reply_consent: true,
  marketing_consent: false,
  received_at: "2027-01-01T00:00:00.000Z",
};

describe("Postgres adapter", () => {
  it("claimDue sends the batch limit then the lease, in that order", async () => {
    const { query, calls } = recordingQuery((text) => {
      if (text === OUTBOX_SQL.claimDue) {
        return [{ receipt: enquiryRow.receipt, attempts: 2 }];
      }
      if (text === OUTBOX_SQL.loadEnquiries) return [enquiryRow];
      return [];
    });

    const store = new PgOutboxStore(query);
    const jobs = await store.claimDue(0, 7, 45_000);

    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0]?.params, [7, 45_000]);
    assert.deepEqual(calls[1]?.params, [[enquiryRow.receipt]]);

    const job = jobs[0];
    assert.ok(job);
    assert.equal(job.attempt, 2, "the fence token is the attempts value the claim returned");
    assert.equal(job.enquiry.email, FICTIONAL_EMAIL);
    assert.equal(job.enquiry.replyConsent, true);
    assert.equal(job.enquiry.receivedAt, Date.parse("2027-01-01T00:00:00.000Z"));
  });

  it("filters earlier receipts in the locked claim before spending an attempt", async () => {
    const { query, calls } = recordingQuery(() => []);
    const store = new PgOutboxStore(query);
    const exclude = [enquiryRow.receipt];
    await store.claimDue(0, 1, 60_000, exclude);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.text, OUTBOX_SQL.claimDueExcluding);
    assert.match(OUTBOX_SQL.claimDueExcluding, /receipt <> ALL\(\$3::uuid\[\]\).*FOR UPDATE SKIP LOCKED.*LIMIT \$1/s);
    assert.deepEqual(calls[0]?.params, [1, 60_000, exclude]);
  });

  it("pins alert work at claim and protects it from a CRM-only worker", async () => {
    const { query, calls } = recordingQuery(() => []);
    const store = new PgOutboxStore(query);
    await store.claimDue(0, 1, 1000, [], true);
    await store.recoverExpiredLeases(0);
    await store.markSent(enquiryRow.receipt, 1, true);
    assert.equal(calls[0]?.text, OUTBOX_SQL.claimWithAlert);
    assert.deepEqual(calls[0]?.params, [1, 1000, []]);
    assert.deepEqual(calls[1]?.params, [5, false]);
    assert.equal(calls[2]?.text, OUTBOX_SQL.markSentAfterAlert);
    assert.match(OUTBOX_SQL.claimWithAlert, /alert_pending = true.*FOR UPDATE SKIP LOCKED/s);
    for (const sql of [OUTBOX_SQL.claimDue, OUTBOX_SQL.claimDueExcluding, OUTBOX_SQL.markSent]) {
      assert.match(sql, /AND NOT alert_pending/);
    }
    assert.match(OUTBOX_SQL.markSentAfterAlert, /alert_pending = false.*attempts = \$2.*AND alert_pending/s);
  });

  it("claimDue makes no second query when nothing is due", async () => {
    const { query, calls } = recordingQuery(() => []);

    const store = new PgOutboxStore(query);
    const jobs = await store.claimDue(0, 5, 1_000);

    assert.equal(jobs.length, 0);
    assert.equal(calls.length, 1);
  });

  it("markRetry sends the attempt limit and the next attempt time", async () => {
    const { query, calls } = recordingQuery(() => [{ state: "pending" }]);

    const store = new PgOutboxStore(query);
    const outcome = await store.markRetry(
      enquiryRow.receipt,
      3,
      Date.parse("2027-01-01T00:00:10.000Z"),
      5,
    );

    assert.equal(outcome, "retried");
    assert.deepEqual(calls[0]?.params, [
      enquiryRow.receipt,
      3,
      5,
      "2027-01-01T00:00:10.000Z",
    ]);
  });

  it("markRetry reports failure when the row comes back failed", async () => {
    const { query } = recordingQuery(() => [{ state: "failed" }]);

    const store = new PgOutboxStore(query);

    assert.equal(await store.markRetry(enquiryRow.receipt, 5, 0, 5), "failed");
  });

  it("markRetry reports a stale fence when no row matches", async () => {
    const { query } = recordingQuery(() => []);

    const store = new PgOutboxStore(query);

    assert.equal(await store.markRetry(enquiryRow.receipt, 1, 0, 5), "stale");
  });

  it("markSent reports a stale fence when no row matches", async () => {
    const { query } = recordingQuery(() => []);

    const store = new PgOutboxStore(query);

    assert.equal(await store.markSent(enquiryRow.receipt, 1), false);
  });

  it("markSent reports success when the row matches", async () => {
    const { query, calls } = recordingQuery(() => [{ receipt: enquiryRow.receipt }]);

    const store = new PgOutboxStore(query);

    assert.equal(await store.markSent(enquiryRow.receipt, 4), true);
    assert.deepEqual(calls[0]?.params, [enquiryRow.receipt, 4]);
  });

  it("recoverExpiredLeases counts the rows it returned", async () => {
    const { query } = recordingQuery(() => [
      { receipt: enquiryRow.receipt },
      { receipt: "00000000-0000-4000-8000-000000000002" },
    ]);

    const store = new PgOutboxStore(query);

    assert.equal(await store.recoverExpiredLeases(0), 2);
  });
});
