import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OUTBOX_SQL } from "../src/sql.ts";

/**
 * These assertions guard the guarantees the worker algorithm depends on.
 *
 * They do not prove the SQL runs — that needs a database. They prove the
 * clauses are still there, so a future edit cannot silently remove the
 * concurrency safety or the completion fence while the TypeScript tests stay
 * green against the in-memory store.
 */

const normalise = (sql: string): string => sql.replace(/\s+/g, " ").trim().toLowerCase();

describe("SQL contract", () => {
  it("the claim statement skips rows another worker holds", () => {
    const sql = normalise(OUTBOX_SQL.claimDue);

    assert.ok(sql.includes("for update skip locked"), "concurrent claims must not block");
    assert.ok(sql.includes("state = 'pending'"), "only pending rows are claimable");
    assert.ok(sql.includes("available_at <= now()"), "only due rows are claimable");
    assert.ok(sql.includes("attempts = o.attempts + 1"), "the claim mints the fence token");
  });

  it("the claim statement leases the row it takes", () => {
    const sql = normalise(OUTBOX_SQL.claimDue);

    assert.ok(sql.includes("state = 'processing'"));
    assert.ok(sql.includes("interval '1 millisecond'"), "the lease is written to available_at");
  });

  it("completion statements fence on state and on the claimed attempt", () => {
    const statements: readonly (readonly [string, string])[] = [
      ["markSent", OUTBOX_SQL.markSent],
      ["markRetry", OUTBOX_SQL.markRetry],
      ["markFailed", OUTBOX_SQL.markFailed],
    ];

    for (const [name, statement] of statements) {
      const sql = normalise(statement);
      assert.ok(sql.includes("state = 'processing'"), `${name} must fence on state`);
      assert.ok(sql.includes("attempts = $2"), `${name} must fence on the claimed attempt`);
    }
  });

  it("a retry can only fail a row that has spent its attempts", () => {
    const sql = normalise(OUTBOX_SQL.markRetry);

    assert.ok(sql.includes("attempts >= $3"), "the attempt limit is enforced in SQL");
    assert.ok(sql.includes("'failed'"));
  });

  it("lease recovery only touches processing rows", () => {
    const sql = normalise(OUTBOX_SQL.recoverExpiredLeases);

    assert.ok(sql.includes("state = 'processing'"));
    assert.ok(sql.includes("available_at <= now()"));
    assert.ok(sql.toLowerCase().includes("case when attempts >= $1 then 'failed' else 'pending' end"), "only recover rows below the limit");
  });

  it("the enquiry load selects the consent columns", () => {
    const sql = normalise(OUTBOX_SQL.loadEnquiries);

    assert.ok(sql.includes("reply_consent"));
    assert.ok(sql.includes("marketing_consent"));
    assert.ok(sql.includes("receipt = any($1::uuid[])"));
  });

  it("no statement deletes an outbox row", () => {
    for (const [name, statement] of Object.entries(OUTBOX_SQL)) {
      assert.equal(
        normalise(statement).includes("delete"),
        false,
        `${name} must not delete: the outbox is the delivery record`,
      );
    }
  });
});
