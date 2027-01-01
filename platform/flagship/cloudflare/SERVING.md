# Cloudflare serving adapter

`handler.mjs` is the Worker-compatible request handler for the flagship
release. It wraps the existing live Worker handler — passed in unchanged — and
serves the flagship on the apex and www hosts. `assemble.mjs` builds
the Worker module from the repository sources and the privately supplied live
guard.

Nothing here deploys, registers a route, changes DNS or activates a binding.

## Interface

```js
import { createFlagshipHandler } from './handler.mjs';

export default createFlagshipHandler({ legacy, manifest, catalogue, subjects, consult });
```

| Option | Shape | Notes |
|---|---|---|
| `legacy` | `{ fetch(request, env, ctx) }` | The current live guard, supplied privately by the operator at assembly time with `--legacy` and never committed here. Called with the exact `Request`, `env` and `ctx` it would have received. |
| `manifest` | release manifest object | `domain` must be `trillionaitech.com`; `routes.files` is the allowlist; `routes.reserved` must include `/index.html`; `routes.modules` must be the two browser modules. |
| `catalogue` | the nine catalogue rows | Validated: nine unique slugs, known stage, non-empty name and tagline. |
| `subjects` | `enquiry-subjects.json` (or its `subjects` array) | Validated: every catalogue slug present, `not-sure` present. |
| `consult` | `({ message, locale, context }) => { reply, context, action }` | The real `consult()` from `server/consultant.ts`, injected by the assembly step. |

The factory throws at construction when any of these is missing or invalid, so
a bad release fails at startup rather than at the first request.

## Routing

The decision is `planRoutes()` from `../browser/domain-plan.mjs`, called with
`pages: ['/']` and `files: manifest.routes.files`.

| Request | Result |
|---|---|
| Any other host | 404 |
| `GET`/`HEAD` on a published page (`/about`, `/products/appforge`, `/services/marketing`, …) | `302` to `/#/about`, query preserved |
| `GET`/`HEAD` `/` | `/flagship-home.html` from `FLAGSHIP_ASSETS` |
| `GET`/`HEAD` an allowlisted application file | that file from `FLAGSHIP_ASSETS` |
| `/api/v1/catalogue` | the nine products, `checkout: false`, `acceptingEnquiries: false`, ETag + 304 |
| `/api/v1/consultation/chat` `POST` | same-origin bounded JSON, answered by the injected `consult()` |
| `/api/v1/enquiries` `POST` | `503 intake_closed` |
| `/api/v1/consultation/slots`, `/api/v1/consultation/book` | `503 calendar_closed` |
| any other `/api/v1/...` | `404 not_found` — never forwarded to the shop |
| Old store, index, learn, free offers, sales assets and domain-plan module | 410 Gone, no Location |
| Policy files and dependencies, customer downloads, courses, verified callback and domain verification | Guard with unchanged request, bindings and context |
| Other paths | 404 |

The production Worker replaces the release archive’s historical bookmark loader with
a direct Flutter bootstrap, a loading indicator and a timed retry and contact fallback.
Only the public shell is indexable. The new sitemap lists the canonical homepage.
The old module URL loads Flutter for cached documents without navigating.
The offline rehearsal fixture is never used as a public fallback.

For rollback preserve this routing boundary and revert only the affected application
assets. Do not restore the retired storefront or its redirect rules.

### Chat

`POST /api/v1/consultation/chat` requires `Origin` equal to the request origin,
`content-type: application/json`, a body of at most 12288 bytes with only
`message` (≤ 800 characters), `locale` (`en` or `es`) and an optional
`context` (`[a-z0-9_-]{0,64}`). Duplicate JSON keys are refused. The reply is
checked against `{ reply: string, context: string, action: 'book'|'none'|'human' }`
before it is returned; anything else is `503 unconfirmed`. Rate limit: 40
messages per client per minute, 8 in flight, 4096 tracked clients.

## Assembly

```bash
node platform/flagship/cloudflare/assemble.mjs \
  --manifest <path to the release manifest> \
  --legacy <path to the current live guard, supplied privately> \
  --out <fresh directory outside the repository>
```

`--legacy` is mandatory and has no default. The current live guard is provided
privately by the operator at assembly time and is copied into the output as
`cloudflare/legacy.mjs`; it is never committed to this repository. The
repository's `workers/course-gate.js` is starter-only — it would break other
purchases — so the script refuses that path. A missing `--legacy`, a missing
value or a missing file fails before any output directory is created.

The output is deterministic — the same inputs produce byte-identical files:

```
<out>/cloudflare/worker.mjs        Worker entry, default export
<out>/cloudflare/handler.mjs       copy of handler.mjs
<out>/cloudflare/consultant.mjs    server/consultant.ts, types stripped,
                                   catalogue inlined (no fs, no readFileSync)
<out>/cloudflare/legacy.mjs        copy of the live guard passed with --legacy
<out>/browser/domain-plan.mjs      the routing plan the handler imports
<out>/release-manifest.json        the manifest that was injected
<out>/assembly-manifest.json       path, size and SHA-256 of each file
```

The consultant module is produced with `node:module` `stripTypeScriptTypes`
and the two filesystem anchors are replaced exactly once each; the script
fails if either anchor is missing or duplicated, or if the stripped module
still mentions `node:fs` or `readFileSync`. The live guard is copied at
assembly time and is never committed here, so no guard, binding or secret is
duplicated in Git.

The destination must be a fresh directory outside the repository.

## Bindings

The Worker inherits the four bindings the existing live handler already uses.
They stay configured on the deployed Worker and are deliberately not listed or
duplicated in this repository. The flagship adds one binding:

- `FLAGSHIP_ASSETS` — the static assets of the release package, with
  `run_worker_first: true` (Worker-first: every request reaches the Worker
  before assets are considered), `html_handling: "none"` and no SPA fallback
  (`not_found_handling: "none"`). The compiled Flutter web output is mounted at
  the root with `index.html` renamed to `flagship-home.html`, and
  `domain-plan.mjs` and `storefront-entry.mjs` sit at the root. The two browser
  modules must be served with a JavaScript MIME type (`text/javascript`); the
  handler passes the binding's `content-type` through unchanged.

When `FLAGSHIP_ASSETS` is absent or its `fetch` fails, `/` and the allowlisted
files answer `503 assets_unavailable` (or `503 unavailable` when the binding
throws). The catalogue and the closed API routes keep working, and nothing
falls through to the shop's `/index.html`.

## Tests

```bash
node --test tests/flagship-cloudflare-serving.test.mjs
```

Covers the homepage, the allowlist, the legacy hand-off (same `Request`, `env`
and `ctx`), the published-page redirects, unknown API rejection, the catalogue
and its ETag, the closed intake/slots/booking routes, chat validation and
limits, missing and failing bindings, invalid construction input, the assembly
of a Worker module from the real consultant source with an explicit test
fixture passed as `--legacy`, and the refusal of a missing `--legacy` or the
starter-only `workers/course-gate.js`.

## Rollback

Reassemble the previous verified Flutter package with the current serving adapter
and unchanged buyer guard. Repeat the retirement and buyer checks before switching.

## Not done here

No deployment, no Worker route, no DNS change, no binding activation and no
wrangler configuration change. The live guard is supplied privately at assembly
time and is never stored in this repository.
