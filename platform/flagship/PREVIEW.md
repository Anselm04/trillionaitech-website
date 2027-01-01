# Flagship preview guide

How to reproduce the local checks and start an isolated, read-only preview of the
compiled flagship site. Everything below runs on `127.0.0.1` only: no publishing,
no domain, no database, no CRM and no credentials.

## Scope

`platform/flagship/` is the Flutter flagship site. The repository root
(`index.html`, `styles.css`, `app.js`, `src/index.ts`, `Dockerfile`,
`nginx.conf`, `fly.toml`, `wrangler.jsonc`) is the earlier static
digital-commerce storefront described in the root `README.md`. None of the
commands below read, build or copy those files, and the preview package leaves
them behind on purpose.

## Prerequisites

The versions `.github/workflows/flagship-qualification.yml` pins:

| Tool | Version | Why |
| --- | --- | --- |
| Flutter | 3.47.7 (`abaf9c523780a608bd46686fd5e53740a07077f8`) | builds `app/build/web`; the workflow clones that branch and asserts the commit |
| Node | 24 | runs `server/main.ts` directly (TypeScript type stripping) and the browser checks |
| Chrome | any recent build | `qualify.mjs` drives it through `playwright-core`; set `CHROME_PATH` |

The workflow runs on pull requests to `main` that touch `platform/flagship/**`,
`tests/flagship*.mjs` or the workflow file itself. Its `outbox` job uses Node
22.18.0 and a disposable PostgreSQL; that is the CRM outbox qualification, not
part of this preview.

## 1. Local checks

The commands from the workflow's `flutter` job, in order.

```bash
cd platform/flagship/app
flutter config --no-analytics
flutter pub get
flutter analyze
flutter test
flutter build web --no-web-resources-cdn --source-maps
test -s build/web/index.html

cd ../browser
npm ci --ignore-scripts --no-audit --no-fund
export CHROME_PATH="$(command -v google-chrome)"
node --test ../server/static.test.ts ../server/revalidation.test.ts
node preflight.mjs
node --test package-preview.test.mjs
node --test preview.test.mjs
node qualify.mjs
```

`preflight.mjs` checks the compiled output and the nine card images without
starting anything. `qualify.mjs` serves the real build through the real server
on `127.0.0.1` with intake closed and drives it in Chrome at 1440, 768 and 390
pixels; it never submits an enquiry.

The workflow also has one step that records a single fictional enquiry through
the local API into a disposable PostgreSQL (`FLAGSHIP_LOCAL_INTAKE=yes`,
`FLAGSHIP_ORIGIN=http://127.0.0.1:8787`, `FLAGSHIP_TEST_PASSWORD`,
`server/schema.sql`, `browser/enquiry.mjs`). It needs Docker and a throwaway
database. Do not point it at anything else.

## 2. Isolated compiled preview

`browser/package-preview.mjs` copies the compiled site into a fresh folder
outside the repository. It refuses a destination that already exists, sits
inside the source tree, or contains it.

```bash
# from the repository root, after the build in step 1
DEST="$(mktemp -d)/flagship-preview"
node platform/flagship/browser/package-preview.mjs "$DEST"
cd "$DEST"
node server/main.ts
```

Then open http://127.0.0.1:8787.

The package holds `app/build/web` (without `.map`, debug artefacts or dotfiles),
`server/{main.ts,api.ts,static.ts,package.json,package-lock.json}`,
`catalogue.json` and `enquiry-subjects.json` — nothing else. No `npm install`,
no database and no network are needed to start it.

Intake is closed: `FLAGSHIP_LOCAL_INTAKE` is unset, so `/api/v1/catalogue`
reports `acceptingEnquiries: false` and `POST /api/v1/enquiries` answers `503
intake_closed`. Do not set `FLAGSHIP_LOCAL_INTAKE` unless you have a disposable
database and intend to record real leads.

## 3. Manual navigation checks

- Home renders at 1440, 768 and 390 pixels with no horizontal overflow.
- Header links: Ecosystem, Products, Services, Solutions, Industries, Portfolio,
  About, FAQ, Contact. Footer: Privacy, Terms.
- `/products/appforge` answers `302` to `/#/products/appforge` with
  `X-Robots-Tag: noindex, nofollow`, and a reload keeps the page. The same holds
  for the other eight product pages and the eight `/services/<slug>` pages.
- Back and forward follow browser history. An unknown hash route shows the
  not-found screen; an unpublished HTTP path such as `/no-such-page` returns a
  plain `404`.
- The theme toggle changes the appearance. The language picker offers English
  and Spanish only.
- `Register interest` opens the enquiry dialog and, with intake closed, reports
  that enquiries are not available on this preview. Do not submit.
- Below 900 px the menu button opens the navigation and reaches Products; at
  900 px and above the header links directly.
- Static responses carry `X-Robots-Tag: noindex, nofollow`, including the `302`
  page redirects. `/api/v1/catalogue` lists nine products with
  `acceptingEnquiries: false`.

## 4. Stopping

`Ctrl+C` in the server terminal (SIGTERM closes the server). Then remove the
package:

```bash
rm -rf "$DEST"
```

Nothing was written inside the repository.

## Limitations

- Loopback only: `127.0.0.1:8787`, no TLS, no domain, not a deployment. Do not
  expose it.
- Intake closed: no enquiry is recorded, no CRM contact is created and no
  message is sent. The form shows only the closed state.
- No database: `server/schema.sql`, `qualify-postgres.sh` and `outbox/` belong
  to the separate PostgreSQL qualification and are not copied into the package.
- No source maps in the package, so browser stack traces point at minified code.
- The preview is `noindex, nofollow` by design; it is not the public site.
- English and Spanish only; the legal pages are English drafts awaiting owner
  review.
- The legacy root storefront is untouched and is not part of this preview.
