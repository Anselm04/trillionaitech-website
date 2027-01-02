// Test-mode only. Instantiate once per server. Before calling, authenticate the
// account, validate Origin/CSRF and rate limits, and reject duplicate JSON keys.
// Never accept the account identifier or any configuration from the payload.
// Send responses with Cache-Control: no-store. Never log keys or session URLs.
//
// Fulfilment is deliberately absent. A return URL proves nothing. A separate
// verified webhook must reconcile the account, test mode, invoice, recurring
// price, currency and amount against a durable order. Deduplicate events and
// invoices transactionally, then handle renewals, refunds and cancellations.
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const plans = [
  ['appforge', 'Starter', 7900], ['appforge', 'Builder', 24900],
  ['appforge', 'Studio', 69900], ['marketing', 'Starter', 14900],
  ['marketing', 'Growth', 49900], ['marketing', 'Agency', 149900],
  ['marketing', 'Enterprise', 249900],
] as const;
const origin = 'http://127.0.0.1:8787';
const api = 'https://api.stripe.com/v1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Env = Readonly<Record<string, string | undefined>>;
type Failure = {status: 400 | 401 | 409 | 429 | 502 | 503; body: {error: string}};
type Result = Failure | {status: 200; body: {url: string; testMode: true}};
type Entry = {plan: string; expires: number; response: Promise<Result>};
const closed = (): Failure => ({status:503, body:{error:'checkout_closed'}});
const failed = (): Failure => ({status:502, body:{error:'checkout_unavailable'}});
const hash = (value:string) => createHash('sha256').update(value).digest('hex');

// Standalone controlled rehearsal. A fresh test UUID per process is unrelated
// to customer accounts. Reject other hosts, forwarded traffic and public keys.
export function localCheckout(env: Env, send: typeof fetch = fetch) {
  const pass = env.TRILLION_LOCAL_REHEARSAL_PASSWORD;
  if (env.FLAGSHIP_ORIGIN !== origin || env.TRILLION_CHECKOUT_MODE !== 'test' ||
      !pass || !/^[a-zA-Z0-9_-]{32,128}$/.test(pass) ||
      !/^sk_test_[a-zA-Z0-9]{16,192}$/.test(env.STRIPE_TEST_SECRET_KEY ?? '')) {
    throw Error('Loopback checkout requires an isolated operator login and test credentials');
  }
  const expected = Buffer.from('Basic '+Buffer.from('operator:'+pass).toString('base64'));
  const account = randomUUID();
  function operator(req: IncomingMessage) {
    if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== '127.0.0.1:8787' ||
        req.headers['x-forwarded-for'] || req.headers.forwarded) return false;
    const actual = Buffer.from(req.headers.authorization ?? '');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
  return {operator, authenticate:async(req:IncomingMessage)=>operator(req) ? account : null,
          start:createTestPlanCheckout(env,send)};
}

export function createTestPlanCheckout(env: Env, send: typeof fetch = fetch) {
  const secret = env.STRIPE_TEST_SECRET_KEY;
  const enabled = env.TRILLION_CHECKOUT_MODE === 'test' && typeof secret === 'string'
    && /^sk_test_[A-Za-z0-9]{16,192}$/.test(secret);
  const prices = plans.map(([slug,tier]) =>
    env['STRIPE_TEST_PRICE_' + slug.toUpperCase() + '_' + tier.toUpperCase()]);
  const replay = new Map<string,Entry>();

  return async function checkout(input: unknown, accountId: string): Promise<Result> {
    if (!enabled) return closed();
    if (typeof accountId !== 'string' || !uuid.test(accountId)) {
      return {status:401,body:{error:'account_required'}};
    }
    const invalid: Failure = {status:400,body:{error:'invalid_checkout'}};
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).sort().join(',') !== 'requestId,slug,tier') return invalid;
    const {requestId,slug,tier} = input as Record<string,unknown>;
    if (typeof requestId !== 'string' || !uuid.test(requestId) ||
        typeof slug !== 'string' || typeof tier !== 'string') return invalid;
    const index = plans.findIndex(([s,t]) => s === slug && t === tier);
    if (index === -1) return invalid;
    const price = prices[index];
    if (!price || !/^price_[A-Za-z0-9]{6,100}$/.test(price) ||
        prices.filter(value => value === price).length !== 1) return closed();
    const cents = plans[index][2];
    // A fixed customer and request always generate the same Stripe key, even
    // across isolates. Changing plans cannot silently create another session.
    const order = hash('test-plan-v1:'+accountId.toLowerCase()+':'+requestId.toLowerCase());
    const now = Date.now();
    for (const [key,item] of replay) if (item.expires <= now) replay.delete(key);
    const prior = replay.get(order);
    if (prior) return prior.plan === price ? prior.response
      : {status:409,body:{error:'request_conflict'}};
    if (replay.size >= 512) return {status:429,body:{error:'checkout_busy'}};

    async function create(): Promise<Result> {
      const signal = AbortSignal.timeout(8000);
      const headers = {authorization:'Bearer '+secret};
      const options = {headers, signal, redirect:'error' as const};
      try {
        // Reject stale, switched, non-USD, metered and non-monthly prices
        // before issuing any checkout. No client-supplied amounts or products.
        const check = await send(api+'/prices/'+price, options);
        if (!check.ok) return failed();
        const p = await check.json();
        if (p?.object !== 'price' || p.id !== price || p.livemode !== false ||
            p.active !== true || p.type !== 'recurring' || p.currency !== 'usd' ||
            p.unit_amount !== cents || p.recurring?.interval !== 'month' ||
            p.recurring.interval_count !== 1 || p.recurring.usage_type !== 'licensed' ||
            p.billing_scheme !== 'per_unit' || p.transform_quantity != null ||
            p.custom_unit_amount != null || p.recurring.trial_period_days != null) return closed();
        const form = new URLSearchParams({
          mode:'subscription', ui_mode:'hosted', 'line_items[0][price]':price!,
          'line_items[0][quantity]':'1', client_reference_id:order,
          'subscription_data[metadata][order]':order,
          'metadata[slug]':slug as string, 'metadata[tier]':tier as string,
          success_url:origin+'/?checkout=test-return#/products/'+slug,
          cancel_url:origin+'/?checkout=test-cancel#/products/'+slug,
        });
        const response = await send(api+'/checkout/sessions',{
          ...options, method:'POST', body:form,
          headers:{...headers,'content-type':'application/x-www-form-urlencoded',
            'idempotency-key':'trillion-test-'+order},
        });
        if (!response.ok) return failed();
        const session = await response.json();
        if (session?.object !== 'checkout.session' || session.livemode !== false ||
            session.mode !== 'subscription' || session.status !== 'open' ||
            session.client_reference_id !== order || session.currency !== 'usd' ||
            session.amount_subtotal !== cents || session.amount_total !== cents ||
            typeof session.id !== 'string' || !/^cs_test_[a-zA-Z0-9]{6,160}$/.test(session.id) ||
            !Number.isSafeInteger(session.expires_at) || session.expires_at*1000 <= Date.now()+120000 ||
            typeof session.url !== 'string' || session.url.length > 8192) return failed();
        const url = new URL(session.url);
        if (url.origin !== 'https://checkout.stripe.com' || url.username || url.password ||
            url.pathname !== '/c/pay/'+session.id) return failed();
        return {status:200,body:{url:url.href,testMode:true}};
      } catch {
        return failed();
      }
    }

    // Collapse concurrent calls for up to one minute. Failures can be retried
    // with the same Stripe idempotency key. Do not persist hosted URLs.
    const response = create();
    replay.set(order,{plan:price, expires:now+60000, response});
    const result = await response;
    if (result.status !== 200 && replay.get(order)?.response === response) replay.delete(order);
    return result;
  };
}
