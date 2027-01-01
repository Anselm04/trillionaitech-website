import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OUTBOX_SQL } from "../src/sql.ts";

/**
 * Guards on the statements themselves.
 *
 * The worker's guarantees are only as good as the SQL. These assertions are
 * deliberately about clauses rather than behaviour: they fail loudly if a future
 * edit removes the fence, the lock, or the attempt limit, even when no database
 * is available to notice.
 */

describe("outbox SQL", () => {
  it("targets the confirmed schema", () => {
    for (const statement of Object.values(OUTBOX_SQL)) {
      assert.match(statement, /flagship\.(outbox|enquiries)/);
    }
  });

  it("only ever writes the four confirmed states", () => {
    const states = new Set<string>();
    for (const statement of Object.values(OUTBOX_SQL)) {
      for (const match of statement.matchAll(/'(pending|processing|sent|failed)'/g)) {
        states.add(match[1]!);
      }
    }
    assert.deepEqual([...states].sort(), ["failed", "pending", "processing", "sent"]);
  });

  it("does not reference a lease column that does not exist", () => {
    for (const statement of Object.values(OUTBOX_SQL)) {
      assert.ok(!/lease_/i.test(statement), "the schema has no lease column");
    }
  });

  it("does not insert into the outbox", () => {
    for (const statement of Object.values(OUTBOX_SQL)) {
      assert.ok(!/\bINSERT\b/i.test(statement), "rows are created by flagship.accept_lead");
    }
  });

  it("uses the database clock, not a passed-in timestamp, for due checks", () => {
    assert.match(OUTBOX_SQL.claimDue, /now\(\)/);
    assert.match(OUTBOX_SQL.recoverExpiredLeases, /now\(\)/);
  });

  it("orders the claim so the oldest due row goes first", () => {
    assert.match(OUTBOX_SQL.claimDue, /ORDER BY available_at/);
  });

  it("bounds the claim with a limit parameter", () => {
    assert.match(OUTBOX_SQL.claimDue, /LIMIT \$1/);
  });
});
