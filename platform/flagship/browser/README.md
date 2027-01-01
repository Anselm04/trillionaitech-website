# Flagship browser qualification

`qualify.mjs` serves the real Flutter web build through the real intake server on
`127.0.0.1` and drives it in real Chrome. It is the only check in this repository
that looks at what a visitor actually sees, rather than what the Dart tests
assert about widgets.

## Running it

```bash
cd platform/flagship/app && flutter build web --release
cd ../.. && node platform/flagship/browser/qualify.mjs
```

Requires Node 24 (for TypeScript type stripping on `../server/api.ts`),
`playwright-core`, and a Chrome build reachable via `CHROME_PATH`, the `chrome`
channel, or Playwright's own Chromium.

## What it asserts

At 1440, 768 and 390:

- the catalogue endpoint reports nine products and `acceptingEnquiries: false`
- `/products/appforge` answers `302` to `/#/products/appforge` with
  `x-robots-tag: noindex, nofollow`
- every published page redirects to its hash route
- the deep link renders, and survives a reload
- `Register interest` shows *Enquiries are not available on this preview*
- back and forward follow history
- the theme toggle changes the appearance
- below 900px the menu opens and reaches Products; above it the header links
  directly
- an unknown route shows the not-found page, and an unpublished path never
  white-screens
- no request left `127.0.0.1`
- the page does not overflow the viewport width

## Deliberate limits

Nothing is submitted. The enquiry form is never given real data, so no contact,
no opportunity and no message is created. The run is read-only against the
server and exits non-zero on any failure.

Flutter renders to a canvas, so assertions are made against the semantics tree
after activating `flt-semantics-placeholder` — the same tree a screen reader
receives. If a control has no accessible name, that is a real accessibility
defect and the check fails rather than falling back to coordinates.
