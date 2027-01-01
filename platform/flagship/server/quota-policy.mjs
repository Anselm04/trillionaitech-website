// Pure admission policy. Not an entitlement store or a payment verifier.
// Invoke inside the product's atomic reservation transaction, using only
// server-verified account, entitlement, clock and counter values.
export function quotaAdmission({ entitlement, counters, requested, now }) {
  const deny = reason => ({ allowed: false, reason });
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  if (!integer(now) || !entitlement || entitlement.status !== 'active' ||
      !integer(entitlement.periodStart) || !integer(entitlement.periodEnd) ||
      now < entitlement.periodStart || now >= entitlement.periodEnd) {
    return deny('entitlement_inactive');
  }
  const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!record(counters) || !record(requested) || !record(entitlement.limits)) {
    return deny('invalid_quota');
  }
  const entries = Object.entries(requested);
  if (!entries.length) return deny('invalid_quota');
  const remaining = Object.create(null);
  for (const [unit, amount] of entries) {
    if (!Object.hasOwn(entitlement.limits, unit) || !Object.hasOwn(counters, unit) ||
        !integer(amount) || amount === 0) return deny('invalid_quota');
    const limit = entitlement.limits[unit];
    const counter = counters[unit];
    if (!integer(limit) || !record(counter) || !integer(counter.used) ||
        !integer(counter.reserved)) return deny('invalid_quota');
    // Subtraction avoids overflow when adding large counters.
    if (counter.used > limit || counter.reserved > limit - counter.used ||
        amount > limit - counter.used - counter.reserved) {
      return deny('quota_exhausted');
    }
    remaining[unit] = limit - counter.used - counter.reserved - amount;
  }
  return { allowed: true, remaining };
}
