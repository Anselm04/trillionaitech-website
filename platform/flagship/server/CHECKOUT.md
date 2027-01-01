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

## Isolated local operator

From a source checkout with the sandbox Flutter build, the Node entrypoint
selects the test adapter only under the explicit test mode above. Set
`FLAGSHIP_ORIGIN=http://127.0.0.1:8787` and supply a separate, randomly generated
32–128 character URL-safe `TRILLION_LOCAL_REHEARSAL_PASSWORD` through the private
environment. The local server challenges the operator on every request. Use the
local username `operator`. Never reuse an account password or Stripe credential.
The customer ID is synthetic, changes on restart and cannot grant access.
The test success and cancel links return to loopback and have no payment authority.
Never expose this server to a public network, tunnel or shared proxy.

## Hosted product checkout

Only AppForge Starter, Builder and Studio and Marketing Starter, Growth and
Agency are eligible for self-service. The two Enterprise tiers have an
explicit enquiry option. Estimated plans and Free do not create sessions.
The isolated test server remains independent of public credentials.

The public Flutter client sends only the product slug, tier and request UUID
to the same-origin POST /api/v1/checkout/sessions. The public Worker never
accepts a customer ID, Price ID, amount or destination from the visitor.
It hands an opaque order ticket to the corresponding private product billing
service. The website holds no Stripe API keys. Do not forward raw customer
access tokens, use a shared agency account or attach generic Payment Links.

The default for both products is closed. No live service is bound by this
change. Each product requires its own authenticated account and a private
service binding (APPFORGE_CHECKOUT or MARKETING_CHECKOUT), plus a future
APPFORGE_RELEASE_UNTIL or MARKETING_RELEASE_UNTIL in UTC epoch milliseconds.
Require verified customer access, fulfilment, cost review and a coordinated
catalogue release before enabling a binding. The expiry is a shutdown control.
Do not repurpose the receipt webhook or the original private delivery service.

The product must issue a short-lived, single-order ticket after sign-in
using a Secure, HttpOnly, SameSite=Strict cookie named __Host-appforge-order
or __Host-marketing-order at path /. Store its hash and bind it to the
authenticated account, product and tier. The code here does not mint tickets.
The private service receives POST /v1/plan-session with the ticket as Bearer,
the UUID as Idempotency-Key, and the original three fields. Atomically redeem
the ticket, deduplicate orders by account, reject conflicting subscriptions,
check quotas and readiness, then call the product’s existing authenticated
checkout implementation. Keep the result for safe retries. Refuse replay
after expiry or completion.

Return a JSON object only after checking the Stripe session, the exact
active recurring USD Price and product, quantity one, selected tier, account
ownership and allowed tax treatment. Fields are requestId, slug, tier,
unitAmount (USD cents before applicable tax), currency (usd), interval (month),
live (true), mode (subscription), status (open), expiresAt (milliseconds)
and url (Stripe-hosted live session). No redirect or custom origin is accepted.
Verify payment and subscription lifecycle events in the product service.
Do not infer success from the browser. Unknown, closed and malformed
responses never open a payment page or substitute email.
