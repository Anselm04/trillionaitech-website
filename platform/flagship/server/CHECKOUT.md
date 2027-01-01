# Subscription checkout rehearsal

The public site cannot create a charge. AI Studio has no payment role.
Only the separately operated, authenticated Node test server can create
Stripe test sessions. The Cloudflare public service has no checkout secret.

## Test boundary

- The normal build has no sandbox action. For a controlled Flutter web test build set
  `--dart-define=TRILLION_CHECKOUT_TEST=true`. Only a server-verified Stripe test URL
  can open after the visitor chooses a tier and explicitly continues.
- Pass a trusted exact origin and a `TestCheckout` object as the seventh argument
  of `website`. Its `authenticate` implementation must verify an existing server-side
  session and return an internal account UUID. Do not trust identity in a body
  or a header supplied by the visitor. The `start` adapter is the result of
  `createTestPlanCheckout(env)` created once for the server.
- Keep `STRIPE_TEST_SECRET_KEY`, `TRILLION_CHECKOUT_MODE=test` and
  `STRIPE_TEST_PRICE_<PRODUCT>_<TIER>` in server configuration. Only seven
  recurring USD monthly prices are eligible. The free option, contract-only
  AppForge Enterprise and every estimated price are excluded. No
  AI builder or frontend receives a credential.
- Exercise `POST /api/v1/checkout/sessions` from the same origin. The JSON
  body contains only `slug`, `tier` and a fresh UUID v4 `requestId`. Reuse
  the same ID on retries. Responses are private and must not be logged.
- Run `node --test platform/flagship/server/plan-checkout.test.ts` from the
  repository root. These tests use simulated Stripe responses and loopback
  HTTP. They do not demonstrate a live provider round trip.

## Before accepting money

Keep the old receipt handler separate. Never unlock service on a return URL.
Verify the product-specific service and customer access first. Match a signed
event, invoice, owned account, exact Stripe Price, currency, amount and
subscription state to a durable pending order. Deduplicate webhook events and
invoice grants in one database transaction. Test renewals, retries, cancellation,
refunds, revocation, tax handling, margin caps and prepaid usage before
activation. A test-mode result never authorizes a production entitlement.
