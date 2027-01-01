# Preparing trillionaitech.com

The apex currently serves a digital shop. On 1 January 2027 NZDT the homepage
offered eight paid resources, email support and a privacy policy. The homepage
links and wording differed from the root index on GitHub. The hosted Studio
preview, its editable draft and the Flutter build also differ from one another.
An old checkout of this repository alone cannot restore the live shop.
The live /index.html had six section targets on 1 January 2027. These were
#main, #top, #shop, #free, #learn and #about. The repository also had #how
and #what. Confirm that the retained shop has the intended targets before
changing traffic. The local test cannot establish that the live shop has them.

## Local rehearsal

Use Node 24. The following checks are safe without a HighLevel location. They
read the repository sitemap, build a route plan and compare the independently
packaged Flutter shell and routes. The rehearsal binds to loopback. The domain
is an HTTP Host header in the server test. Install the pinned dependencies
before running the browser tests.

```sh
node --test tests/flagship-domain*.test.mjs
(cd platform/flagship/app && flutter pub get && flutter build web --no-web-resources-cdn)
(cd platform/flagship/browser && npm ci --ignore-scripts --no-audit --no-fund)
CHROME_PATH="$(command -v google-chrome)" node --test platform/flagship/browser/package-preview.test.mjs
```

The [loopback test server](browser/domain-rehearsal.mjs) applies the
[route plan](browser/domain-plan.mjs) to each HTTP request. It starts on
the old site. Only the test can select the candidate or roll back. In the
package test the apex serves the prepared Flutter shell, both JavaScript
modules and the image named by the sharing tags. The test compares the JPEG
bytes with the brand asset, checks that www, /index.html and /refunds.html
stay on the old site, and switches back on the same socket listener. The
legacy HTML comes from the repository. No public hostname is resolved.

The browser test modifies only an in-memory copy of the packaged shell.
It replaces the normal bootstrap with [one entry point](browser/storefront-entry.mjs)
that either restores an existing bookmark or loads Flutter. Chrome checks
eight section targets against the repository storefront markup with legacy
scripts, external resources and forms blocked. It also tests a change from
an open Flutter About page to the old shop bookmark in the same tab, Back,
query strings, the new homepage, product and missing-page routes. The
ordinary preview has no legacy store and retains the original bootstrap.

On 1 January 2027 NZDT the live shop and its refund page both linked to
support@trillionaitech.com. The flagship contact page and consultant use
that address for past purchases and direct visitors to the original
[digital product policy](https://trillionaitech.com/refunds.html). New work
and calendar enquiries stay with hello@trillionaitech.com. Browser visitors can open an email draft with only the selected address. The
copy action works independently. Opening a draft cannot establish inbox
delivery. Verify delivery separately in isolation.

Only the rehearsal homepage gets a proposed canonical URL, Open Graph tags
and a large-image card. They use the existing title, description and packaged
hero image. Chrome checks the parsed tags and tests the image on loopback.
Keep noindex in place. Before launch, verify the real image URL, the legacy
shop's canonical URL, link sharing and crawler access on the final host.
A hash route still shares the same initial HTML as the homepage.

The [buyer access test](../../tests/flagship-domain-worker.test.mjs) runs
the repository's Starter and commercial Workers separately with disposable
signing keys, in-memory storage and a local origin fixture. Before, during
and after the switch, it submits a new synthetic callback, checks rejection
of a changed body, follows the session handoff manually and verifies that
earlier buyer cookies still open the protected fixture. No Stripe request,
customer record, real purchase or Cloudflare binding is involved. This checks
code and routing only. It cannot verify the deployed Worker, restore the
production data, or prove that the live origin serves every sitemap entry.

| Path or request | Required handling for a future switch |
| --- | --- |
| Apex homepage and the exact approved product, service and information routes | Route to the qualified release. Include only paths in its reviewed asset manifest. |
| Existing policy pages ending in .html, free resources, learning articles, courses, downloads and legacy assets | Keep the original origin and its access rules. Check each saved customer URL. Avoid a blanket asset or HTML rewrite. |
| Payment callbacks, including POST /api/stripe-webhook | Keep the original handler, body and validation intact. Never redirect or replay a transaction for testing. |
| Existing shop section bookmarks | Resolve recognised anchors on the client before Flutter starts. Keep /index.html at the old shop without redirecting to /. Check each live section ID and serve both entry modules with a JavaScript MIME type if adopting this mapping. |
| Checkout and intake in the rehearsal | Keep checkout closed and reject enquiry requests. No live leads, payment events or CRM worker. |
| Other hosts including www | Preserve existing routing. No DNS or email-record change is necessary to run these tests. |

## Before changing public traffic

1. Capture the actual current Worker version and bindings, active routes and
   origin revision in the authorised deployment console. Preserve the original
   site for rollback, including the course gate, protected files and callbacks.
   Both wrangler.jsonc (workers/course-gate.js) and wrangler.commercial.jsonc
   (workers/commercial-gate.js) name the same service. Confirm the active
   handler and version independently. Never export customer data or secrets.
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
