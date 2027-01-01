// Server-side quota ledger: reservation, settlement, release and idempotency.
//
// Pure and storage-agnostic. Every function mutates the plain `ledger` object
// it is handed and returns a plain result; nothing here reads the clock, the
// network or the environment. `entitlement` and `now` must come from
// server-verified sources, exactly as `quotaAdmission` requires.
//
// Atomicity contract: each call performs its admission check and its counter
// write with no `await` in between, so two concurrent jobs in the same process
// can never spend the same allowance twice. A persistent caller must run one
// call inside a single database transaction with the same guarantee.
//
// This module never verifies payment and never grants access. It only tracks
// what an already-verified entitlement has left.

import { quotaAdmission } from "./quota-policy.mjs";

const MAX_KEY_LENGTH = 200;

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

const isText = (value) => typeof value === "string" && value.trim().length > 0;

const deny = (reason) => ({ allowed: false, reason });

function validKey(key) {
  return isText(key) && key.length <= MAX_KEY_LENGTH;
}

function sameRequest(left, right) {
  if (!isRecord(left) || !isRecord(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  for (const unit of leftKeys) {
    if (!Object.hasOwn(right, unit)) return false;
    if (left[unit] !== right[unit]) return false;
  }
  return true;
}

function snapshot(reservation) {
  return {
    key: reservation.key,
    accountId: reservation.accountId,
    periodStart: reservation.periodStart,
    requested: { ...reservation.requested },
    state: reservation.state,
    createdAt: reservation.createdAt,
    ...(reservation.settledAt === undefined ? {} : { settledAt: reservation.settledAt }),
    ...(reservation.actual === undefined ? {} : { actual: { ...reservation.actual } }),
  };
}

/** A fresh, empty ledger. Plain data, safe to serialise. */
export function createLedger() {
  return { accounts: Object.create(null), reservations: Object.create(null) };
}

function validLedger(ledger) {
  return isRecord(ledger) && isRecord(ledger.accounts) && isRecord(ledger.reservations);
}

/**
 * The counters a fresh period starts from, without mutating the ledger.
 * A period that has rolled over is treated as empty rather than reset in place,
 * so a denial can never leave a half-written account entry behind.
 */
function counterView(ledger, accountId, entitlement) {
  const entry = ledger.accounts[accountId];
  const current = entry && entry.periodStart === entitlement.periodStart ? entry.units : null;
  const view = Object.create(null);
  for (const unit of Object.keys(entitlement.limits)) {
    const existing = current && Object.hasOwn(current, unit) ? current[unit] : null;
    view[unit] = existing ? { used: existing.used, reserved: existing.reserved } : { used: 0, reserved: 0 };
  }
  return view;
}

/** Commit a counter change for the reservation's own period only. */
function commit(ledger, reservation, change) {
  const entry = ledger.accounts[reservation.accountId];
  if (!entry || entry.periodStart !== reservation.periodStart) return false;
  for (const [unit, delta] of Object.entries(change)) {
    const counter = entry.units[unit];
    if (!counter) return false;
    counter.used += delta.used;
    counter.reserved += delta.reserved;
  }
  return true;
}

/**
 * Reserve `requested` units for a job.
 *
 * Idempotent by `key`: replaying the same key with the same request returns the
 * original reservation and changes nothing. The same key with a different
 * request, or for a different account, is refused rather than silently reused.
 */
export function reserve(ledger, { key, entitlement, requested, now }) {
  if (!validLedger(ledger)) return deny("invalid_ledger");
  if (!validKey(key)) return deny("invalid_key");
  if (!isRecord(entitlement) || !isText(entitlement.accountId)) {
    return deny("invalid_entitlement");
  }

  const existing = ledger.reservations[key];
  if (existing) {
    if (existing.accountId !== entitlement.accountId) return deny("idempotency_conflict");
    if (!sameRequest(existing.requested, requested)) return deny("idempotency_conflict");
    return { allowed: true, replayed: true, reservation: snapshot(existing) };
  }

  const view = counterView(ledger, entitlement.accountId, entitlement);
  const admission = quotaAdmission({ entitlement, counters: view, requested, now });
  if (!admission.allowed) return admission;

  const entry = ledger.accounts[entitlement.accountId];
  if (!entry || entry.periodStart !== entitlement.periodStart) {
    ledger.accounts[entitlement.accountId] = {
      periodStart: entitlement.periodStart,
      units: view,
    };
  }
  const units = ledger.accounts[entitlement.accountId].units;
  for (const [unit, amount] of Object.entries(requested)) {
    units[unit].reserved += amount;
  }

  const reservation = {
    key,
    accountId: entitlement.accountId,
    periodStart: entitlement.periodStart,
    requested: { ...requested },
    state: "reserved",
    createdAt: now,
  };
  ledger.reservations[key] = reservation;
  return { allowed: true, replayed: false, reservation: snapshot(reservation) };
}

/**
 * Settle a reservation against the usage actually consumed.
 *
 * `actual` may be lower than the reservation (the remainder is released) but
 * never higher: overspending past what was admitted is refused, leaving the
 * reservation untouched so the caller can decide what to do.
 */
export function settle(ledger, { key, accountId, actual, now }) {
  if (!validLedger(ledger)) return deny("invalid_ledger");
  if (!validKey(key)) return deny("invalid_key");
  if (!isText(accountId)) return deny("invalid_account");

  const reservation = ledger.reservations[key];
  if (!reservation || reservation.accountId !== accountId) return deny("unknown_reservation");

  if (reservation.state === "settled") {
    if (!sameRequest(reservation.actual ?? {}, actual ?? {})) return deny("reservation_conflict");
    return { allowed: true, replayed: true, reservation: snapshot(reservation) };
  }
  if (reservation.state === "released") return deny("reservation_released");

  if (!isRecord(actual)) return deny("invalid_usage");
  for (const [unit, amount] of Object.entries(actual)) {
    if (!Object.hasOwn(reservation.requested, unit)) return deny("invalid_usage");
    if (!isCount(amount)) return deny("invalid_usage");
    if (amount > reservation.requested[unit]) return deny("actual_exceeds_reservation");
  }

  const change = Object.create(null);
  for (const [unit, reserved] of Object.entries(reservation.requested)) {
    change[unit] = { used: actual[unit] ?? 0, reserved: -reserved };
  }
  commit(ledger, reservation, change);

  reservation.state = "settled";
  reservation.settledAt = now;
  reservation.actual = { ...actual };
  return { allowed: true, replayed: false, reservation: snapshot(reservation) };
}

/**
 * Release a reservation that never ran, returning its units to the allowance.
 * A settled reservation cannot be released: its usage is already recorded.
 */
export function release(ledger, { key, accountId, now }) {
  if (!validLedger(ledger)) return deny("invalid_ledger");
  if (!validKey(key)) return deny("invalid_key");
  if (!isText(accountId)) return deny("invalid_account");

  const reservation = ledger.reservations[key];
  if (!reservation || reservation.accountId !== accountId) return deny("unknown_reservation");

  if (reservation.state === "released") {
    return { allowed: true, replayed: true, reservation: snapshot(reservation) };
  }
  if (reservation.state === "settled") return deny("reservation_settled");

  const change = Object.create(null);
  for (const [unit, reserved] of Object.entries(reservation.requested)) {
    change[unit] = { used: 0, reserved: -reserved };
  }
  commit(ledger, reservation, change);

  reservation.state = "released";
  reservation.settledAt = now;
  return { allowed: true, replayed: false, reservation: snapshot(reservation) };
}

/**
 * What the customer has left, and when the allowance renews.
 *
 * Returns `null` when the entitlement is not active or `now` is outside the
 * period, so a caller cannot present a stale allowance as current. Read-only
 * account access is never withdrawn: an exhausted allowance reports zeros
 * rather than disappearing.
 */
export function remaining(ledger, { entitlement, now }) {
  if (!validLedger(ledger)) return null;
  if (!isRecord(entitlement) || !isRecord(entitlement.limits)) return null;
  if (entitlement.status !== "active") return null;
  if (!isCount(now)) return null;
  if (now < entitlement.periodStart || now >= entitlement.periodEnd) return null;

  const entry = ledger.accounts[entitlement.accountId];
  const current = entry && entry.periodStart === entitlement.periodStart ? entry.units : null;
  const units = Object.create(null);

  for (const [unit, limit] of Object.entries(entitlement.limits)) {
    if (!isCount(limit)) return null;
    const counter = current && Object.hasOwn(current, unit) ? current[unit] : null;
    const used = counter ? counter.used : 0;
    const reserved = counter ? counter.reserved : 0;
    units[unit] = Math.max(0, limit - used - reserved);
  }

  return { units, renewalAt: entitlement.periodEnd };
}
