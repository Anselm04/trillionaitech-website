// Offline tests for the verified-webhook -> entitlement engine.
// No network, no Stripe account, no database: every event is signed locally
// with a throwaway secret and every identifier is fictional.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';

import {
  emptyLedger,
  entitlementFor,
  processStripeEvent,
  verifyStripeSignature,
} from './subscription-entitlement.mjs';

const SECRET = 'whsec_test_only_not_a_real_secret';
const T0 = 1_700_000_000_000;
const PERIOD_END = Math.floor(T0 / 1000) + 30 * 24 * 60 * 60;

const ORDER = {
  orderId: 'order_test_0001',
  accountId: 'acct_test_0001',
  slug: 'appforge',
  tier: 'professional',
  priceId: 'price_test_professional',
  unitAmount: 19900,
  currency: 'usd',
  mode: 'test',
  status: 'pending',
};

function sign(event, { secret = SECRET, at = T0 } = {}) {
  const payload = JSON.stringify(event);
  const t = Math.floor(at / 1000);
  const v1 = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  return { payload, header: `t=${t},v1=${v1}` };
}

function event(type, object, id = 'evt_test_0001', livemode = false) {
  return { id, type, livemode, data: { object } };
}

const session = (over = {}) => ({
  id: 'cs_test_0001',
  mode: 'subscription',
  payment_status: 'paid',
  livemode: false,
  client_reference_id: ORDER.orderId,
  subscription: 'sub_test_0001',
  amount_total: ORDER.unitAmount,
  currency: ORDER.currency,
  ...over,
});

/** Activate the order and return the ledger, so later events have a subject. */
function activated() {
  const out = processStripeEvent({
    ledger: emptyLedger(),
    event: event('checkout.session.completed', session()),
    order: ORDER,
    now: T0,
  });
  assert.equal(out.applied, true, `activation failed: ${out.reason}`);
  return out.ledger;
}

/* ------------------------------------------------------------------ signature */

test('a correctly signed payload verifies and tampering is refused', () => {
  const { payload, header } = sign(event('checkout.session.completed', session()));
  assert.deepEqual(
    verifyStripeSignature({ payload, header, secret: SECRET, now: T0 }),
    { ok: true },
  );

  const tampered = payload.replace('19900', '100');
  assert.deepEqual(
    verifyStripeSignature({ payload: tampered, header, secret: SECRET, now: T0 }),
    { ok: false, reason: 'signature_mismatch' },
  );
  assert.deepEqual(
    verifyStripeSignature({ payload, header, secret: 'whsec_other', now: T0 }),
    { ok: false, reason: 'signature_mismatch' },
  );
});

test('stale timestamps and malformed headers are refused', () => {
  const { payload, header } = sign(event('checkout.session.completed', session()));
  assert.deepEqual(
    verifyStripeSignature({ payload, header, secret: SECRET, now: T0 + 301_000 }),
    { ok: false, reason: 'timestamp_outside_tolerance' },
  );
  assert.deepEqual(
    verifyStripeSignature({ payload, header, secret: SECRET, now: T0 - 301_000 }),
    { ok: false, reason: 'timestamp_outside_tolerance' },
  );
  for (const bad of ['', 'v1=abc', 't=notanumber,v1=' + 'a'.repeat(64), 't=1,v1=zz']) {
    const out = verifyStripeSignature({ payload, header: bad, secret: SECRET, now: T0 });
    assert.equal(out.ok, false, `header ${JSON.stringify(bad)} should not verify`);
  }
  assert.deepEqual(
    verifyStripeSignature({ payload, header, secret: '', now: T0 }),
    { ok: false, reason: 'missing_secret' },
  );
});

test('any matching v1 signature in the header is accepted', () => {
  const { payload, header } = sign(event('checkout.session.completed', session()));
  const rotated = `${header},v1=${'b'.repeat(64)}`;
  assert.deepEqual(
    verifyStripeSignature({ payload, header: rotated, secret: SECRET, now: T0 }),
    { ok: true },
  );
});

/* ------------------------------------------------------------------ activation */

test('a paid subscription session activates the matching order', () => {
  const ledger = activated();
  assert.deepEqual(entitlementFor(ledger, ORDER.accountId, ORDER.slug, T0), {
    active: true,
    tier: 'professional',
    status: 'active',
  });
  assert.equal(ledger.subscriptions.sub_test_0001.status, 'active');
  assert.equal(ledger.subscriptions.sub_test_0001.priceId, ORDER.priceId);
  assert.equal(ledger.events.evt_test_0001.outcome, 'activated');
});

test('an unpaid session never grants access', () => {
  const out = processStripeEvent({
    ledger: emptyLedger(),
    event: event('checkout.session.completed', session({ payment_status: 'unpaid' })),
    order: ORDER,
    now: T0,
  });
  assert.equal(out.applied, false);
  assert.equal(out.reason, 'payment_not_confirmed');
  assert.equal(entitlementFor(out.ledger, ORDER.accountId, ORDER.slug, T0).active, false);
});

test('a test-mode event cannot fulfil a live order', () => {
  const liveOrder = { ...ORDER, mode: 'live' };
  const out = processStripeEvent({
    ledger: emptyLedger(),
    event: event('checkout.session.completed', session({ livemode: false })),
    order: liveOrder,
    now: T0,
  });
  assert.equal(out.reason, 'mode_mismatch');
  assert.equal(out.applied, false);
});

test('amount, currency and order mismatches are refused untouched', () => {
  const cases = [
    [session({ amount_total: 100 }), 'amount_mismatch'],
    [session({ currency: 'nzd' }), 'currency_mismatch'],
    [session({ client_reference_id: 'order_someone_else' }), 'order_mismatch'],
    [session({ mode: 'payment' }), 'not_a_subscription'],
    [session({ subscription: null }), 'missing_subscription'],
  ];
  for (const [object, reason] of cases) {
    const ledger = emptyLedger();
    const out = processStripeEvent({
      ledger,
      event: event('checkout.session.completed', object),
      order: ORDER,
      now: T0,
    });
    assert.equal(out.reason, reason);
    assert.equal(out.applied, false);
    assert.equal(out.ledger, ledger, 'a refusal must not produce a new ledger');
    assert.deepEqual(ledger, emptyLedger(), 'a refusal must not mutate the ledger');
  }
});

test('an already fulfilled order cannot be activated twice', () => {
  const ledger = activated();
  const out = processStripeEvent({
    ledger,
    event: event('checkout.session.completed', session(), 'evt_test_0002'),
    order: { ...ORDER, status: 'fulfilled' },
    now: T0,
  });
  assert.equal(out.reason, 'order_not_pending');
  assert.equal(out.applied, false);
});

test('a replayed event id is a no-op', () => {
  const ledger = activated();
  const out = processStripeEvent({
    ledger,
    event: event('checkout.session.completed', session()),
    order: ORDER,
    now: T0 + 5_000,
  });
  assert.equal(out.reason, 'duplicate');
  assert.equal(out.applied, false);
  assert.equal(out.ledger, ledger);
});

/* ------------------------------------------------------------------ lifecycle */

test('a failed payment suspends the entitlement and keeps the record', () => {
  const ledger = activated();
  const out = processStripeEvent({
    ledger,
    event: event('invoice.payment_failed', {
      id: 'in_test_0001',
      subscription: 'sub_test_0001',
      livemode: false,
    }, 'evt_test_0002'),
    now: T0 + 1000,
  });
  assert.equal(out.applied, true);
  assert.equal(out.reason, 'suspended');
  assert.equal(out.ledger.subscriptions.sub_test_0001.status, 'past_due');
  assert.equal(out.ledger.subscriptions.sub_test_0001.accountId, ORDER.accountId);
  assert.deepEqual(entitlementFor(out.ledger, ORDER.accountId, ORDER.slug, T0 + 1000), {
    active: false,
    tier: 'professional',
    status: 'suspended',
  });
});

test('a paid invoice renews and restores a suspended entitlement', () => {
  const suspended = processStripeEvent({
    ledger: activated(),
    event: event('invoice.payment_failed', {
      subscription: 'sub_test_0001',
      livemode: false,
    }, 'evt_test_0002'),
    now: T0 + 1000,
  }).ledger;

  const out = processStripeEvent({
    ledger: suspended,
    event: event('invoice.paid', {
      id: 'in_test_0002',
      subscription: 'sub_test_0001',
      paid: true,
      livemode: false,
      amount_paid: ORDER.unitAmount,
      currency: ORDER.currency,
      lines: { data: [{ period: { end: PERIOD_END } }] },
    }, 'evt_test_0003'),
    now: T0 + 2000,
  });
  assert.equal(out.applied, true);
  assert.equal(out.reason, 'renewed');
  assert.equal(out.ledger.invoices.in_test_0002, 'sub_test_0001');
  assert.equal(out.ledger.subscriptions.sub_test_0001.currentPeriodEnd, PERIOD_END * 1000);
  assert.deepEqual(entitlementFor(out.ledger, ORDER.accountId, ORDER.slug, T0 + 2000), {
    active: true,
    tier: 'professional',
    status: 'active',
  });
  // Access lapses once the paid period ends.
  assert.equal(
    entitlementFor(out.ledger, ORDER.accountId, ORDER.slug, PERIOD_END * 1000 + 1).status,
    'expired',
  );
});

test('a cancelled subscription revokes access at the end of the paid period', () => {
  const out = processStripeEvent({
    ledger: activated(),
    event: event('customer.subscription.deleted', {
      id: 'sub_test_0001',
      livemode: false,
      current_period_end: PERIOD_END,
    }, 'evt_test_0002'),
    now: T0 + 1000,
  });
  assert.equal(out.applied, true);
  assert.equal(out.reason, 'revoked');
  assert.equal(out.ledger.subscriptions.sub_test_0001.status, 'canceled');
  assert.equal(entitlementFor(out.ledger, ORDER.accountId, ORDER.slug, T0 + 1000).status, 'revoked');
  assert.equal(
    entitlementFor(out.ledger, ORDER.accountId, ORDER.slug, PERIOD_END * 1000 + 1).active,
    false,
  );
});

test('a full refund revokes immediately and a partial refund does not', () => {
  const renewed = processStripeEvent({
    ledger: activated(),
    event: event('invoice.paid', {
      id: 'in_test_0003',
      subscription: 'sub_test_0001',
      paid: true,
      livemode: false,
      amount_paid: ORDER.unitAmount,
      currency: ORDER.currency,
      lines: { data: [{ period: { end: PERIOD_END } }] },
    }, 'evt_test_0002'),
    now: T0 + 1000,
  }).ledger;

  const partial = processStripeEvent({
    ledger: renewed,
    event: event('charge.refunded', {
      invoice: 'in_test_0003',
      livemode: false,
      refunded: false,
      amount: ORDER.unitAmount,
      amount_refunded: 500,
    }, 'evt_test_0003'),
    now: T0 + 2000,
  });
  assert.equal(partial.reason, 'partial_refund');
  assert.equal(partial.applied, false);
  assert.equal(entitlementFor(partial.ledger, ORDER.accountId, ORDER.slug, T0 + 2000).active, true);

  const full = processStripeEvent({
    ledger: renewed,
    event: event('charge.refunded', {
      invoice: 'in_test_0003',
      livemode: false,
      refunded: true,
      amount: ORDER.unitAmount,
      amount_refunded: ORDER.unitAmount,
    }, 'evt_test_0004'),
    now: T0 + 3000,
  });
  assert.equal(full.applied, true);
  assert.equal(full.reason, 'refunded');
  assert.equal(entitlementFor(full.ledger, ORDER.accountId, ORDER.slug, T0 + 3000).active, false);
});

test('events for an unknown subscription or invoice are refused', () => {
  const ledger = activated();
  const orphan = processStripeEvent({
    ledger,
    event: event('invoice.paid', {
      subscription: 'sub_never_seen',
      paid: true,
      livemode: false,
      amount_paid: ORDER.unitAmount,
      currency: ORDER.currency,
    }, 'evt_test_0002'),
    now: T0,
  });
  assert.equal(orphan.reason, 'unknown_subscription');
  assert.equal(orphan.applied, false);

  const noInvoice = processStripeEvent({
    ledger,
    event: event('charge.refunded', {
      invoice: 'in_never_seen',
      livemode: false,
      refunded: true,
      amount: ORDER.unitAmount,
      amount_refunded: ORDER.unitAmount,
    }, 'evt_test_0003'),
    now: T0,
  });
  assert.equal(noInvoice.reason, 'unknown_invoice');
  assert.equal(noInvoice.applied, false);
});

/* ------------------------------------------------------------------ hygiene */

test('unknown event types are recorded and ignored', () => {
  const ledger = emptyLedger();
  const out = processStripeEvent({
    ledger,
    event: event('customer.created', { id: 'cus_test_0001' }),
    now: T0,
  });
  assert.equal(out.applied, false);
  assert.equal(out.reason, 'ignored');
  assert.equal(out.ledger.events.evt_test_0001.outcome, 'ignored');
  assert.deepEqual(out.ledger.entitlements, {});
});

test('malformed events and ledgers are refused without throwing', () => {
  for (const bad of [null, {}, { id: 'evt_1' }, { id: 'evt_1', type: 'x', data: {} }]) {
    const out = processStripeEvent({ ledger: emptyLedger(), event: bad, now: T0 });
    assert.equal(out.reason, 'malformed_event');
    assert.equal(out.applied, false);
  }
  const out = processStripeEvent({
    ledger: { events: {} },
    event: event('checkout.session.completed', session()),
    order: ORDER,
    now: T0,
  });
  assert.equal(out.reason, 'malformed_ledger');
  assert.equal(out.applied, false);
});

test('each product keeps its own entitlement on one account', () => {
  const ledger = activated();
  const second = processStripeEvent({
    ledger,
    event: event('checkout.session.completed', session({
      subscription: 'sub_test_0002',
      client_reference_id: 'order_test_0002',
      amount_total: 29900,
    }), 'evt_test_0002'),
    order: {
      ...ORDER,
      orderId: 'order_test_0002',
      slug: 'marketing',
      tier: 'professional',
      unitAmount: 29900,
    },
    now: T0 + 1000,
  });
  assert.equal(second.applied, true);
  assert.equal(entitlementFor(second.ledger, ORDER.accountId, 'appforge', T0).active, true);
  assert.equal(entitlementFor(second.ledger, ORDER.accountId, 'marketing', T0).active, true);
  assert.equal(entitlementFor(second.ledger, 'acct_someone_else', 'appforge', T0).active, false);
  assert.deepEqual(entitlementFor(second.ledger, 'acct_someone_else', 'appforge', T0), {
    active: false,
    tier: null,
    status: 'none',
  });
});
