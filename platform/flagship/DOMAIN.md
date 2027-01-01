# Preparing trillionaitech.com

The apex currently serves a digital shop. On 1 January 2027 NZDT the homepage
offered eight paid resources, email support and a privacy policy. The homepage
links and wording differed from the root index on GitHub. The hosted Studio
preview, its editable draft and the Flutter build also differ from one another.
An old checkout of this repository alone cannot restore the live shop.

## Local rehearsal

Use Node 24. The following checks are safe without a HighLevel location. They
read the repository sitemap, build a route plan and compare the independently
packaged Flutter shell and routes. Only a loopback socket is used. The domain
is an HTTP Host header in the final test.

```sh
node --test tests/flagship-domain.test.mjs
(cd platform/flagship/app && flutter pub get && flutter build web --no-web-resources-cdn)
node --test platform/flagship/browser/package-preview.test.mjs
```

The [plan](browser/domain-plan.mjs) is inactive. No request handler imports it.
Tests run it with both the candidate flag and its default rollback state.
They cannot prove that the existing origin serves every sitemap entry, that
the actual payment webhook works or that course entitlements are valid.

| Path or request | Required handling for a future switch |
| --- | --- |
| Apex homepage and the exact approved product, service and information routes | Route to the qualified release. Include only paths in its reviewed asset manifest. |
| Existing policy pages ending in .html, free resources, learning articles, courses, downloads and legacy assets | Keep the original origin and its access rules. Check each saved customer URL. Avoid a blanket asset or HTML rewrite. |
| Payment callbacks, including POST /api/stripe-webhook | Keep the original handler, body and validation intact. Never redirect or replay a transaction for testing. |
| Existing shop section bookmarks | Resolve recognised anchors on the client before Flutter starts. Verify that /index.html still serves the prior shop without redirecting to / before wiring the proposed mapping. |
| Checkout and intake in the rehearsal | Keep checkout closed and reject enquiry requests. No live leads, payment events or CRM worker. |
| Other hosts including www | Preserve existing routing. No DNS or email-record change is necessary to run these tests. |

## Before changing public traffic

1. Capture the actual current Worker version and bindings, active routes and
   origin revision in the authorised deployment console. Preserve the original
   site for rollback, including the course gate, protected files and callbacks.
   The repository configuration points to workers/course-gate.js. Confirm
   the active version independently. Never export customer data or secrets.
2. Resolve conflicting preview delivery indicators. Qualify the intended
   release in isolation, with the [release register](RELEASE.md), real CRM
   receipt and internal inbox evidence, customer automations suppressed and
   owner-reviewed legal and release copy. Confirm the serving host can run
   the agreed application. The local Node server binds only to loopback.
3. Compare the final routes with the current live URL inventory. Verify
   storefront bookmarks and existing support links on a separately authorised
   staging surface. Test any entitlement checks only in an isolated test
   environment. Review page titles, canonical destinations, redirects and
   crawler rules. Never deploy the noindex test package as the public release.
4. For a separately authorised switch, use the reviewed immutable build and
   preserve the previous version. Check key pages, existing buyer routes and
   the enquiry state immediately. On any mismatch or unexpected delivery,
   restore the saved version and routes. Recheck the shop, support and
   protected paths before retrying. Do not replay payments or pending leads.
