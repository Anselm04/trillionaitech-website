// Verified Stripe webhook -> durable subscription -> entitlement.
//
// Pure and fail-closed. No network, no clock, no environment reads: the caller
// supplies the raw request body, the Stripe-Signature header, the shared
// webhook secret, the durable pending order the server recorded before it
// created the Checkout session, and the current time in milliseconds.
//
// A browser return URL is never an input to this module. Access is granted
// only from a signature-verified event whose account, price, currency, amount
// and test/live mode all match the order the server itself wrote down. Every
// refusal returns the ledger untouched, so a bad event can never half-apply.
import { createHmac, timingSafeEqual } from 'node:crypto';

const HEX64 = /^[0-9a-f]{64}$/;
const DEFAULT_TOLERANCE_MS = 300_000;
const MODES = new Set(['test', 'live']);
const LEDGER_KEYS = ['events', 'invoices', 'subscriptions', 'entitlements'];

const text = (value) => typeof value === 'string' && value.trim().length > 0;
const cents = (value) => Number.isInteger(value) && value >= 0;

/** The durable store shape. Plain JSON so it survives a database round trip. */
export function emptyLedger() {
  return { events: {}, invoices: {}, subscriptions: {}, entitlements: {} };
}

function wellFormedLedger(ledger) {
  return (
    Boolean(ledger) &&
    typeof ledger === 'object' &&
    LEDGER_KEYS.every(
      (key) =>
        ledger[key] && typeof ledger[key] === 'object' && !Array.isArray(ledger[key]),
    )
  );
}

function wellFormedOrder(order) {
  return (
    Boolean(order) &&
    typeof order === 'object' &&
    text(order.orderId) &&
    text(order.accountId) &&
    text(order.slug) &&
    text(order.tier) &&
    text(order.priceId) &&
    cents(order.unitAmount) &&
    text(order.currency) &&
    MODES.has(order.mode) &&
    text(order.status)
  );
}

/**
 * Verify a Stripe-Signature header against the raw request body.
 *
 * Stripe signs `<unix seconds>.<payload>` with HMAC-SHA256 and sends
 * `t=<seconds>,v1=<hex>[,v1=<hex>...]`. `now` is milliseconds, so the
 * timestamp is scaled before the tolerance comparison.
 */
export function verifyStripeSignature({
  payload,
  header,
  secret,
  now,
  tolerance = DEFAULT_TOLERANCE_MS,
} = {}) {
  if (!text(secret)) return { ok: false, reason: 'missing_secret' };
  if (typeof payload !== 'string' || payload.length === 0) {
    return { ok: false, reason: 'missing_payload' };
  }
  if (!text(header)) return { ok: false, reason: 'missing_signature' };
  if (!Number.isFinite(now)) return { ok: false, reason: 'missing_clock' };
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    return { ok: false, reason: 'invalid_tolerance' };
  }

  let timestamp = null;
  const signatures = [];
  for (const part of header.split(',')) {
    const at = part.indexOf('=');
    if (at <= 0) return { ok: false, reason: 'malformed_signature' };
    const key = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    if (key === 't') {
      if (timestamp !== null || !/^[0-9]{1,12}$/.test(value)) {
        return { ok: false, reason: 'malformed_signature' };
      }
      timestamp = Number(value);
    } else if (key === 'v1') {
      if (!HEX64.test(value)) return { ok: false, reason: 'malformed_signature' };
      signatures.push(value);
    }
  }
  if (timestamp === null) return { ok: false, reason: 'missing_timestamp' };
  if (signatures.length === 0) return { ok: false, reason: 'missing_signature' };
  if (Math.abs(now - timestamp * 1000) > tolerance) {
    return { ok: false, reason: 'timestamp_outside_tolerance' };
  }

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest();
  for (const candidate of signatures) {
    const actual = Buffer.from(candidate, 'hex');
    if (actual.length === expected.length && timingSafeEqual(actual, expected)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: 'signature_mismatch' };
}

/**
 * Apply one signature-verified Stripe event to the ledger.
 *
 * Returns `{ ledger, applied, reason }`. `ledger` is a fresh object on success
 * and the original reference on every refusal, so callers can persist only
 * when `applied` is true.
 */
export function processStripeEvent({ ledger, event, order, now } = {}) {
  if (!wellFormedLedger(ledger)) return { ledger, applied: false, reason: 'malformed_ledger' };
  if (!Number.isFinite(now)) return { ledger, applied: false, reason: 'missing_clock' };
  if (
    !event ||
    typeof event !== 'object' ||
    !text(event.id) ||
    !text(event.type) ||
    !event.data ||
    typeof event.data !== 'object' ||
    !event.data.object ||
    typeof event.data.object !== 'object'
  ) {
    return { ledger, applied: false, reason: 'malformed_event' };
  }
  if (ledger.events[event.id]) return { ledger, applied: false, reason: 'duplicate' };

  const object = event.data.object;
  const next = structuredClone(ledger);
  const finish = (outcome, applied) => {
    next.events[event.id] = { type: event.type, outcome, at: now };
    return { ledger: next, applied, reason: outcome };
  };
  const hold = (accountId, slug) => next.entitlements[accountId]?.[slug] ?? null;

  switch (event.type) {
    case 'checkout.session.completed': {
      if (!wellFormedOrder(order)) return { ledger, applied: false, reason: 'missing_order' };
      if (order.status !== 'pending') return { ledger, applied: false, reason: 'order_not_pending' };
      if (object.mode !== 'subscription') {
        return { ledger, applied: false, reason: 'not_a_subscription' };
      }
      if (object.payment_status !== 'paid') {
        return { ledger, applied: false, reason: 'payment_not_confirmed' };
      }
      if (object.livemode !== (order.mode === 'live')) {
        return { ledger, applied: false, reason: 'mode_mismatch' };
      }
      if (object.client_reference_id !== order.orderId) {
        return { ledger, applied: false, reason: 'order_mismatch' };
      }
      if (!text(object.subscription)) {
        return { ledger, applied: false, reason: 'missing_subscription' };
      }
      if (object.amount_total !== order.unitAmount) {
        return { ledger, applied: false, reason: 'amount_mismatch' };
      }
      if (object.currency !== order.currency) {
        return { ledger, applied: false, reason: 'currency_mismatch' };
      }

      const subscriptionId = object.subscription;
      next.subscriptions[subscriptionId] = {
        subscriptionId,
        accountId: order.accountId,
        slug: order.slug,
        tier: order.tier,
        priceId: order.priceId,
        unitAmount: order.unitAmount,
        currency: order.currency,
        mode: order.mode,
        status: 'active',
        currentPeriodEnd: null,
        updatedAt: now,
      };
      next.entitlements[order.accountId] = {
        ...(next.entitlements[order.accountId] ?? {}),
        [order.slug]: {
          tier: order.tier,
          status: 'active',
          subscriptionId,
          since: now,
          until: null,
          updatedAt: now,
        },
      };
      return finish('activated', true);
    }

    case 'invoice.paid': {
      const subscriptionId = text(object.subscription) ? object.subscription : null;
      const sub = subscriptionId ? next.subscriptions[subscriptionId] : null;
      if (!sub) return { ledger, applied: false, reason: 'unknown_subscription' };
      if (object.paid !== true) {
        return { ledger, applied: false, reason: 'payment_not_confirmed' };
      }
      if (object.livemode !== (sub.mode === 'live')) {
        return { ledger, applied: false, reason: 'mode_mismatch' };
      }
      if (object.amount_paid !== sub.unitAmount) {
        return { ledger, applied: false, reason: 'amount_mismatch' };
      }
      if (object.currency !== sub.currency) {
        return { ledger, applied: false, reason: 'currency_mismatch' };
      }
      const held = hold(sub.accountId, sub.slug);
      if (!held) return { ledger, applied: false, reason: 'unknown_entitlement' };

      const periodEnd = object.lines?.data?.[0]?.period?.end;
      if (Number.isFinite(periodEnd)) sub.currentPeriodEnd = periodEnd * 1000;
      sub.status = 'active';
      sub.updatedAt = now;
      if (text(object.id)) next.invoices[object.id] = subscriptionId;

      held.status = 'active';
      held.until = sub.currentPeriodEnd;
      held.updatedAt = now;
      return finish('renewed', true);
    }

    case 'invoice.payment_failed': {
      const subscriptionId = text(object.subscription) ? object.subscription : null;
      const sub = subscriptionId ? next.subscriptions[subscriptionId] : null;
      if (!sub) return { ledger, applied: false, reason: 'unknown_subscription' };
      if (object.livemode !== (sub.mode === 'live')) {
        return { ledger, applied: false, reason: 'mode_mismatch' };
      }
      const held = hold(sub.accountId, sub.slug);
      if (!held) return { ledger, applied: false, reason: 'unknown_entitlement' };

      // Suspend, never delete: the customer's record and data stay intact.
      sub.status = 'past_due';
      sub.updatedAt = now;
      held.status = 'suspended';
      held.updatedAt = now;
      return finish('suspended', true);
    }

    case 'customer.subscription.deleted': {
      const sub = next.subscriptions[object.id];
      if (!sub) return { ledger, applied: false, reason: 'unknown_subscription' };
      if (object.livemode !== (sub.mode === 'live')) {
        return { ledger, applied: false, reason: 'mode_mismatch' };
      }
      const held = hold(sub.accountId, sub.slug);
      if (!held) return { ledger, applied: false, reason: 'unknown_entitlement' };

      const periodEnd = object.current_period_end;
      if (Number.isFinite(periodEnd)) sub.currentPeriodEnd = periodEnd * 1000;
      sub.status = 'canceled';
      sub.updatedAt = now;
      held.status = 'revoked';
      held.until = sub.currentPeriodEnd ?? now;
      held.updatedAt = now;
      return finish('revoked', true);
    }

    case 'charge.refunded': {
      const subscriptionId = text(object.invoice) ? next.invoices[object.invoice] : null;
      const sub = subscriptionId ? next.subscriptions[subscriptionId] : null;
      if (!sub) return { ledger, applied: false, reason: 'unknown_invoice' };
      if (object.livemode !== (sub.mode === 'live')) {
        return { ledger, applied: false, reason: 'mode_mismatch' };
      }
      if (
        object.refunded !== true ||
        !cents(object.amount) ||
        object.amount === 0 ||
        !cents(object.amount_refunded) ||
        object.amount_refunded < object.amount
      ) {
        return { ledger, applied: false, reason: 'partial_refund' };
      }
      const held = hold(sub.accountId, sub.slug);
      if (!held) return { ledger, applied: false, reason: 'unknown_entitlement' };

      sub.status = 'refunded';
      sub.updatedAt = now;
      held.status = 'revoked';
      held.until = now;
      held.updatedAt = now;
      return finish('refunded', true);
    }

    default:
      return finish('ignored', false);
  }
}

/** What an account may use right now for one product. */
export function entitlementFor(ledger, accountId, slug, now) {
  const held = ledger?.entitlements?.[accountId]?.[slug];
  if (!held) return { active: false, tier: null, status: 'none' };
  const expired = Number.isFinite(held.until) && held.until <= now;
  return {
    active: held.status === 'active' && !expired,
    tier: held.tier,
    status: expired ? 'expired' : held.status,
  };
}
