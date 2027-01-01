// Offline tests for the server-side quota ledger.
//
// Pure Node 24, no network, no database, no clock: every timestamp is supplied
// by the test. Run with:
//   node --test platform/flagship/server/quota-ledger.test.mjs

import assert from "node:assert/strict";
import test from "node:test";

import {
  createLedger,
  release,
  remaining,
  reserve,
  settle,
} from "./quota-ledger.mjs";

const PERIOD_START = Date.UTC(2026, 0, 1);
const PERIOD_END = Date.UTC(2026, 1, 1);
const NOW = Date.UTC(2026, 0, 15);
const NEXT_PERIOD_END = Date.UTC(2026, 2, 1);
const NEXT_NOW = Date.UTC(2026, 1, 10);

function entitlement(overrides = {}) {
  return {
    accountId: "acct_test",
    status: "active",
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    limits: { credits: 20, requests: 3 },
    ...overrides,
  };
}

function left(ledger, ent, now = NOW) {
  const result = remaining(ledger, { entitlement: ent, now });
  assert.ok(result, "remaining() should report an active period");
  /* The ledger uses null-prototype maps; spread so deepEqual compares values. */
  return { ...result.units };
}

test("reserve admits a job and reduces the reported allowance", () => {
  const ledger = createLedger();
  const ent = entitlement();

  const result = reserve(ledger, {
    key: "job-1",
    entitlement: ent,
    requested: { credits: 5, requests: 1 },
    now: NOW,
  });

  assert.equal(result.allowed, true);
  assert.equal(result.replayed, false);
  assert.equal(result.reservation.state, "reserved");
  assert.deepEqual(result.reservation.requested, { credits: 5, requests: 1 });
  assert.deepEqual(left(ledger, ent), { credits: 15, requests: 2 });
});

test("reserve is idempotent for the same key and the same request", () => {
  const ledger = createLedger();
  const ent = entitlement();
  const request = { key: "job-1", entitlement: ent, requested: { credits: 5 }, now: NOW };

  const first = reserve(ledger, request);
  const second = reserve(ledger, request);

  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(second.replayed, true);
  assert.equal(second.reservation.createdAt, first.reservation.createdAt);
  assert.deepEqual(left(ledger, ent), { credits: 15, requests: 3 });
});

test("the same key with a different request is refused, not silently reused", () => {
  const ledger = createLedger();
  const ent = entitlement();

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 5 }, now: NOW });
  const conflict = reserve(ledger, {
    key: "job-1",
    entitlement: ent,
    requested: { credits: 6 },
    now: NOW,
  });

  assert.equal(conflict.allowed, false);
  assert.equal(conflict.reason, "idempotency_conflict");
  assert.deepEqual(left(ledger, ent), { credits: 15, requests: 3 });
});

test("a key belonging to another account cannot be replayed across tenants", () => {
  const ledger = createLedger();
  const mine = entitlement();
  const theirs = entitlement({ accountId: "acct_other" });

  reserve(ledger, { key: "job-1", entitlement: mine, requested: { credits: 5 }, now: NOW });
  const crossTenant = reserve(ledger, {
    key: "job-1",
    entitlement: theirs,
    requested: { credits: 5 },
    now: NOW,
  });

  assert.equal(crossTenant.allowed, false);
  assert.equal(crossTenant.reason, "idempotency_conflict");
  assert.deepEqual(left(ledger, theirs), { credits: 20, requests: 3 });
});

test("concurrent jobs can never overspend the allowance", async () => {
  const ledger = createLedger();
  const ent = entitlement({ limits: { credits: 5 } });

  const results = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      Promise.resolve().then(() =>
        reserve(ledger, {
          key: `job-${index}`,
          entitlement: ent,
          requested: { credits: 1 },
          now: NOW,
        }),
      ),
    ),
  );

  const admitted = results.filter((result) => result.allowed);
  const refused = results.filter((result) => !result.allowed);

  assert.equal(admitted.length, 5);
  assert.equal(refused.length, 15);
  assert.ok(refused.every((result) => result.reason === "quota_exhausted"));
  assert.deepEqual(left(ledger, ent), { credits: 0 });
});

test("reserve fails closed on an inactive, expired or malformed entitlement", () => {
  const ledger = createLedger();

  const inactive = reserve(ledger, {
    key: "job-1",
    entitlement: entitlement({ status: "canceled" }),
    requested: { credits: 1 },
    now: NOW,
  });
  assert.equal(inactive.reason, "entitlement_inactive");

  const expired = reserve(ledger, {
    key: "job-2",
    entitlement: entitlement(),
    requested: { credits: 1 },
    now: PERIOD_END,
  });
  assert.equal(expired.reason, "outside_period");

  const unknownUnit = reserve(ledger, {
    key: "job-3",
    entitlement: entitlement(),
    requested: { seats: 1 },
    now: NOW,
  });
  assert.equal(unknownUnit.reason, "unknown_unit");

  const fractional = reserve(ledger, {
    key: "job-4",
    entitlement: entitlement(),
    requested: { credits: 1.5 },
    now: NOW,
  });
  assert.equal(fractional.reason, "invalid_quota");

  const negative = reserve(ledger, {
    key: "job-5",
    entitlement: entitlement(),
    requested: { credits: -1 },
    now: NOW,
  });
  assert.equal(negative.reason, "invalid_quota");

  const noAccount = reserve(ledger, {
    key: "job-6",
    entitlement: entitlement({ accountId: "" }),
    requested: { credits: 1 },
    now: NOW,
  });
  assert.equal(noAccount.reason, "invalid_entitlement");

  const badKey = reserve(ledger, {
    key: "   ",
    entitlement: entitlement(),
    requested: { credits: 1 },
    now: NOW,
  });
  assert.equal(badKey.reason, "invalid_key");

  assert.deepEqual(left(ledger, entitlement()), { credits: 20, requests: 3 });
});

test("settle records actual usage and releases the unused remainder", () => {
  const ledger = createLedger();
  const ent = entitlement();

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 10 }, now: NOW });
  assert.deepEqual(left(ledger, ent), { credits: 10, requests: 3 });

  const settled = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { credits: 4 },
    now: NOW + 1000,
  });

  assert.equal(settled.allowed, true);
  assert.equal(settled.reservation.state, "settled");
  assert.deepEqual(settled.reservation.actual, { credits: 4 });
  assert.deepEqual(left(ledger, ent), { credits: 16, requests: 3 });
});

test("settle is idempotent and refuses a conflicting replay", () => {
  const ledger = createLedger();
  const ent = entitlement();

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 10 }, now: NOW });
  settle(ledger, { key: "job-1", accountId: "acct_test", actual: { credits: 4 }, now: NOW });

  const replay = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { credits: 4 },
    now: NOW + 5000,
  });
  assert.equal(replay.allowed, true);
  assert.equal(replay.replayed, true);

  const conflict = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { credits: 9 },
    now: NOW + 5000,
  });
  assert.equal(conflict.allowed, false);
  assert.equal(conflict.reason, "reservation_conflict");
  assert.deepEqual(left(ledger, ent), { credits: 16, requests: 3 });
});

test("settle refuses usage above the reservation and leaves it reserved", () => {
  const ledger = createLedger();
  const ent = entitlement();

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 10 }, now: NOW });
  const overspend = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { credits: 11 },
    now: NOW,
  });

  assert.equal(overspend.allowed, false);
  assert.equal(overspend.reason, "actual_exceeds_reservation");
  assert.equal(ledger.reservations["job-1"].state, "reserved");
  assert.deepEqual(left(ledger, ent), { credits: 10, requests: 3 });
});

test("settle refuses an unknown unit and a foreign account", () => {
  const ledger = createLedger();
  const ent = entitlement();

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 10 }, now: NOW });

  const unknownUnit = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { seats: 1 },
    now: NOW,
  });
  assert.equal(unknownUnit.reason, "invalid_usage");

  const foreign = settle(ledger, {
    key: "job-1",
    accountId: "acct_other",
    actual: { credits: 1 },
    now: NOW,
  });
  assert.equal(foreign.reason, "unknown_reservation");

  const missing = settle(ledger, {
    key: "job-unknown",
    accountId: "acct_test",
    actual: { credits: 1 },
    now: NOW,
  });
  assert.equal(missing.reason, "unknown_reservation");

  assert.deepEqual(left(ledger, ent), { credits: 10, requests: 3 });
});

test("release returns the reservation and cannot follow a settlement", () => {
  const ledger = createLedger();
  const ent = entitlement();

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 10 }, now: NOW });
  const released = release(ledger, { key: "job-1", accountId: "acct_test", now: NOW });

  assert.equal(released.allowed, true);
  assert.equal(released.reservation.state, "released");
  assert.deepEqual(left(ledger, ent), { credits: 20, requests: 3 });

  const replay = release(ledger, { key: "job-1", accountId: "acct_test", now: NOW + 10 });
  assert.equal(replay.replayed, true);
  assert.deepEqual(left(ledger, ent), { credits: 20, requests: 3 });

  const settleAfterRelease = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { credits: 1 },
    now: NOW,
  });
  assert.equal(settleAfterRelease.reason, "reservation_released");

  reserve(ledger, { key: "job-2", entitlement: ent, requested: { credits: 10 }, now: NOW });
  settle(ledger, { key: "job-2", accountId: "acct_test", actual: { credits: 10 }, now: NOW });
  const releaseAfterSettle = release(ledger, {
    key: "job-2",
    accountId: "acct_test",
    now: NOW,
  });
  assert.equal(releaseAfterSettle.reason, "reservation_settled");
  assert.deepEqual(left(ledger, ent), { credits: 10, requests: 3 });
});

test("a rolled-over period starts from a full allowance", () => {
  const ledger = createLedger();
  const first = entitlement();
  const second = entitlement({ periodStart: PERIOD_END, periodEnd: NEXT_PERIOD_END });

  reserve(ledger, { key: "job-1", entitlement: first, requested: { credits: 12 }, now: NOW });
  assert.deepEqual(left(ledger, first), { credits: 8, requests: 3 });

  assert.deepEqual(left(ledger, second, NEXT_NOW), { credits: 20, requests: 3 });

  const fresh = reserve(ledger, {
    key: "job-2",
    entitlement: second,
    requested: { credits: 15 },
    now: NEXT_NOW,
  });
  assert.equal(fresh.allowed, true);
  assert.deepEqual(left(ledger, second, NEXT_NOW), { credits: 5, requests: 3 });
});

test("settling a reservation from a closed period does not touch the new one", () => {
  const ledger = createLedger();
  const first = entitlement();
  const second = entitlement({ periodStart: PERIOD_END, periodEnd: NEXT_PERIOD_END });

  reserve(ledger, { key: "job-1", entitlement: first, requested: { credits: 12 }, now: NOW });
  reserve(ledger, { key: "job-2", entitlement: second, requested: { credits: 15 }, now: NEXT_NOW });

  const late = settle(ledger, {
    key: "job-1",
    accountId: "acct_test",
    actual: { credits: 12 },
    now: NEXT_NOW,
  });

  assert.equal(late.allowed, true);
  assert.equal(late.reservation.state, "settled");
  assert.deepEqual(left(ledger, second, NEXT_NOW), { credits: 5, requests: 3 });
});

test("remaining reports the renewal date and keeps reporting zeros when exhausted", () => {
  const ledger = createLedger();
  const ent = entitlement({ limits: { credits: 5 } });

  const before = remaining(ledger, { entitlement: ent, now: NOW });
  assert.equal(before.renewalAt, PERIOD_END);
  assert.deepEqual({ ...before.units }, { credits: 5 });

  reserve(ledger, { key: "job-1", entitlement: ent, requested: { credits: 5 }, now: NOW });
  const exhausted = remaining(ledger, { entitlement: ent, now: NOW });

  assert.ok(exhausted, "read-only account access survives exhaustion");
  assert.equal(exhausted.renewalAt, PERIOD_END);
  assert.deepEqual({ ...exhausted.units }, { credits: 0 });
});

test("remaining returns null outside an active period", () => {
  const ledger = createLedger();
  const ent = entitlement();

  assert.equal(remaining(ledger, { entitlement: ent, now: PERIOD_END }), null);
  assert.equal(remaining(ledger, { entitlement: ent, now: PERIOD_START - 1 }), null);
  assert.equal(
    remaining(ledger, { entitlement: entitlement({ status: "past_due" }), now: NOW }),
    null,
  );
  assert.equal(remaining(ledger, { entitlement: ent, now: "now" }), null);
});

test("malformed ledgers and entitlements fail closed", () => {
  const ent = entitlement();

  assert.equal(
    reserve(null, { key: "job-1", entitlement: ent, requested: { credits: 1 }, now: NOW }).reason,
    "invalid_ledger",
  );
  assert.equal(
    reserve(createLedger(), { key: "job-1", entitlement: null, requested: { credits: 1 }, now: NOW })
      .reason,
    "invalid_entitlement",
  );
  assert.equal(
    reserve(createLedger(), {
      key: "job-1",
      entitlement: ent,
      requested: {},
      now: NOW,
    }).reason,
    "invalid_quota",
  );
  assert.equal(remaining(createLedger(), { entitlement: null, now: NOW }), null);
});
