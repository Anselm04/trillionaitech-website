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


## Owner-approved subscription launch contract (2027-01-02)

This section is the standing release and customer-flow requirement for the nine
flagship products on the approved light website. The preceding implementation
notes describe the presently guarded checkout path and test rehearsal, not
completed functionality for every product. See [engineering issue #65](https://github.com/Anselm04/trillionaitech-website/issues/65).

### Locked price schedule

The following are owner-approved **USD per month**, for the existing named
standard paid tiers. These amounts supersede earlier proposed or indicative
amounts. They do not authorize product availability, tax treatment, or automatic
charges. Enterprise remains individually quoted pending final approval. Keep
existing contracted subscriptions on their agreed terms.

| Product | Entry tier | Middle tier | Higher tier |
| --- | ---: | ---: | ---: |
| AppForge | Starter $79 | Builder $249 | Studio $699 |
| TrillionAI Marketing | Starter $149 | Growth $499 | Agency $1,499 |
| TrillionAI Manager | Starter $99 | Growth $299 | Business $899 |
| TrillionAI TestLab | Starter $149 | Team $499 | Scale $1,499 |
| TrillionEngine | Creator $99 | Team $349 | Studio $999 |
| TrillionAI Audit | Starter $199 | Growth $699 | Business $1,999 |
| TrillionAI Observability | Starter $99 | Growth $349 | Business $999 |
| TrillionAI Education | Learner $79 | Pro $199 | Classroom $599 |
| TrillionOS-Security | Personal $99 | Team $399 | Business $999 |

Reconcile the product-owned price policies, server-controlled Stripe Price IDs,
website cards, checkout and entitlements with this schedule before release. The
website prices were synchronized in #71; the corresponding Stripe price records
were reconciled, with new prices staged inactive. The account and price mapping
must be confirmed from authorized server configuration before activation. Do not
publish credentials, private account configuration, customer identities or
payment details. Do not overwrite previous Stripe Price IDs or migrate existing
subscriptions merely to align a new-purchase price.

### Required customer transaction and usage lifecycle

| Step | Required behavior | Evidence required before release |
| --- | --- | --- |
| 1. Select plan | The visitor selects a standard plan, and the product establishes a verified account/session and the selected tier. | Exact catalogue parity for all 27 prices; authenticated same-origin request with no arbitrary account or price input. |
| 2. Pay | The product service creates one idempotent, account-bound session for the exact recurring USD Stripe Price and redirects to Stripe-hosted Checkout. | Correct plan, amount, currency, cadence and account; malformed/expired requests or unavailable products fail closed. Card details are entered only on Stripe. No email fallback for standard paid plans. |
| 3. Activate | A successfully settled payment is verified server-side using signed Stripe events and invoice/account/subscription/price correlation. | Exactly-once durable entitlement grant and access to the purchased product; return URLs and frontend success messages alone grant nothing. Duplicate or reordered events cannot duplicate access or credit. |
| 4. Meter | Reserve billable operations atomically and reconcile actual usage against each tier's approved allowance. Expose balance and next renewal. | Real work consumes only its authorized measured quota; concurrent work, retries and restarts cannot exceed the allowance or double-charge. Other tenants cannot access this account or its data. |
| 5. Pause | When allowance is exhausted, stop new billable processing, safely checkpoint/pause resumable projects and retain work, authorized read-only and account access. Do not silently top up, delete or reset work. | Demonstrate exhaustion, pause, interrupted jobs, process restart, recovery and no further billable admission while insufficient. Preserve data under the applicable retention policy. |
| 6. Renew or add credits | A verified successful recurring invoice credits the new period exactly once; explicitly purchased prepaid extra credits can also restore authorized capacity. Resume from preserved project state only when the account has sufficient valid entitlement and quota. | Paid renewal or approved top-up unlocks and resumes the same project. Duplicate and failed invoices, cancellation, refund, chargeback, expiry or revocation do not cause an unauthorized unlock or charge. |

Free/non-consuming demonstrations and individually quoted Enterprise enquiries
stay outside the ordinary paid checkout flow. Any future free billable allowance
must be cost-qualified; never provide unrestricted consumption or automatic paid
top-ups. Resource caps, cost transparency and user authorization for extra spend
must be enforced by each product's backend, not only by the website UI.

### Launch gate — keep product checkout paused

The owner expressly requires that **all nine products are completed, up and
running on the approved website, independently qualified for the lifecycle above
and able to fulfill purchases before live product subscription checkout opens**.
Continue engineering while checkout remains closed; do not bypass a gate to make
a release appear ready. This requirement is separate from the existing course
receipt and protected download flow, which must remain intact.

- Use isolated Stripe test-mode journeys for all nine products and 27 standard
  paid tiers; record exact source revisions, test results, actual generated or
  delivered product access, pause/resume evidence and independent verification.
- Verify the actual live service bindings and release controls, deployed code,
  Stripe price readiness, tax treatment, data isolation, measured cost limits,
  browser layout and existing customer-access regression tests. Local or CI
  success alone does not establish production readiness.
- Use the existing Stripe merchant account and hosted Checkout, not a replacement
  account or unrelated marketplace integration. Do not change payout and
  accounting arrangements or incur additional expenditure. Do not charge any
  real customer or make an unauthorized test payment to qualify the system.
- Only after every product passes the acceptance gate, coordinate the qualified
  release and activate the exact new-purchase prices and checkout routes. Verify
  the non-charging live customer entry path and maintain tested rollback. If a
  product or its purchase/usage path is unavailable, keep purchases closed.

This contract records required behavior, not a claim that the full experience
has already been implemented or qualified. Future engineering must reconcile
actual source and evidence before updating the acceptance checklist in #65.
