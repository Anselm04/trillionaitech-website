# Flagship browser qualification

`qualify.mjs` serves the real Flutter web build through the real intake server on
`127.0.0.1` and drives it in real Chrome. It checks the navigation, appearance controls and closed enquiry path in the compiled app.

## Running it

```bash
cd platform/flagship/app
flutter pub get
flutter build web --release --no-web-resources-cdn
cd ../browser
npm ci --ignore-scripts --no-audit --no-fund
node qualify.mjs
```

Requires Node 24 (for TypeScript type stripping on `../server/api.ts`),
`playwright-core`, and a Chrome build reachable via `CHROME_PATH`, the `chrome`
channel, or Playwright's own Chromium.

## What it asserts

The checks run at 1440, 768 and 390 pixels.

- the catalogue endpoint reports nine products and `acceptingEnquiries: false`
- `/products/appforge` answers `302` to `/#/products/appforge` with
  `x-robots-tag: noindex, nofollow`
- each static navigation page redirects to its hash route
- the deep link renders, and survives a reload
- `Register interest` shows *Enquiries are not available on this preview*
- back and forward follow history
- the theme toggle changes the appearance
- below 900px the menu opens and reaches Products. At 900px and above the header links
  directly
- an unknown hash route displays the not-found screen, and an unpublished HTTP path returns 404
- no request left `127.0.0.1`
- the page does not overflow the viewport width

## Deliberate limits

`qualify.mjs` submits nothing. The enquiry form is never given real data, so no contact,
no opportunity and no message is created. The run is read-only against the
server and exits non-zero on any failure.

Flutter renders to a canvas, so assertions are made against the semantics tree
after activating `flt-semantics-placeholder` — the same tree a screen reader
receives. If a control has no accessible name, that is a real accessibility
defect and the check fails.


## Local receipt and recovery journeys

The separate `enquiry.mjs` suite runs under the [qualification workflow](../../../.github/workflows/flagship-qualification.yml)
with a loopback server, synthetic inputs and a disposable PostgreSQL database.
It never starts a delivery worker. Use those setup and cleanup commands. Never
point these tests at a public host or an existing database.

| Invocation | Expected outcome |
| --- | --- |
| `node browser/enquiry.mjs` | An AppForge product enquiry without marketing permission recovers its receipt after a lost acknowledgement. |
| `node browser/enquiry.mjs --service` | A marketing service enquiry opts in. A replay with changed permission fails. |
| `node browser/enquiry.mjs --consultation` | A Spanish mobile visitor cancels, returns and records an edited website plan. No draft email or permission survives cancellation. |
| `node browser/enquiry.mjs --timeout` | A real Manager acknowledgement is held beyond the client timeout. A late 202 cannot dismiss the form or trigger a second request. A manual retry returns the same receipt. |

Run these from `platform/flagship`. Restart only the local server between
visitors. The SQL checks keep all four receipts in the same database and
require four pending outbox rows with no delivery attempts. See
[RELEASE.md](../RELEASE.md) for the independent provider checks.
