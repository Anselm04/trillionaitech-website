import test from 'node:test';
import assert from 'node:assert/strict';
import { quotaAdmission } from './quota-policy.mjs';

const base = () => ({
  entitlement: { status: 'active', periodStart: 100, periodEnd: 200,
    limits: { credits: 100, requests: 16 } },
  counters: { credits: { used: 70, reserved: 20 }, requests: { used: 15, reserved: 0 } },
  requested: { credits: 10, requests: 1 }, now: 150,
});
test('exact remaining allowance can be reserved', () => {
  const r = quotaAdmission(base());
  assert.equal(r.allowed, true);
  assert.equal(r.remaining.credits, 0);
  assert.equal(r.remaining.requests, 0);
});
test('one exhausted dimension denies the entire request', () => {
  const x = base(); x.requested.requests = 2;
  assert.deepEqual(quotaAdmission(x), { allowed: false, reason: 'quota_exhausted' });
});
test('existing reservations count against the limit', () => {
  const x = base(); x.requested.credits = 11;
  assert.equal(quotaAdmission(x).reason, 'quota_exhausted');
});
test('expiry and inactive payment states deny admission', () => {
  for (const status of ['past_due', 'canceled', 'unpaid', 'incomplete']) {
    const x = base(); x.entitlement.status = status;
    assert.equal(quotaAdmission(x).reason, 'entitlement_inactive');
  }
  for (const now of [99, 200, 201]) {
    const x = base(); x.now = now;
    assert.equal(quotaAdmission(x).reason, 'entitlement_inactive');
  }
});
test('renewed verified period admits work with new counters', () => {
  const x = base(); x.now = 200; x.entitlement.periodStart = 200;
  x.entitlement.periodEnd = 300; x.counters.credits = { used: 0, reserved: 0 };
  assert.equal(quotaAdmission(x).allowed, true);
});
test('invalid and unknown dimensions fail closed', () => {
  for (const requested of [{}, { credits: -1 }, { credits: 0 }, { credits: 1.5 },
    { credits: Infinity }, { unknown: 1 }, { credits: '1' }]) {
    const x = base(); x.requested = requested;
    assert.equal(quotaAdmission(x).reason, 'invalid_quota');
  }
  const x = base(); delete x.counters.credits;
  assert.equal(quotaAdmission(x).reason, 'invalid_quota');
});
