# Flagship website preview

Use the Flutter site in `platform/flagship`. The root Dockerfile and storefront
belong to the earlier site. The preview runs on loopback with enquiry intake
and checkout closed. It never needs production credentials.

## Build and verify

Start at the repository root on Linux. Use Flutter 3.47.7 at
`abaf9c523780a608bd46686fd5e53740a07077f8`, Node 24 and Google Chrome,
as in `.github/workflows/flagship-qualification.yml`. Fetching build dependencies
requires network access. The browser checks exercise the local site only.

```bash
(
  set -euo pipefail
  cd platform/flagship/app
  flutter pub get
  flutter analyze
  flutter test
  flutter build web --no-web-resources-cdn --source-maps
  test -s build/web/index.html
  cd ../browser
  npm ci --ignore-scripts --no-audit --no-fund
  export CHROME_PATH="$(command -v google-chrome)"
  test -x "$CHROME_PATH"
  node --test ../server/static.test.ts ../server/revalidation.test.ts
  node --test ../../../tests/flagship*.test.mjs
  node preflight.mjs
  node --test package-preview.test.mjs
  node --test preview.test.mjs
  node qualify.mjs
)
```

## Start an isolated copy

After all checks pass, run from the same repository root. The packager
requires a fresh destination outside the source tree. It omits source maps,
debug files and dotfiles. The resulting copy runs offline without a database.

```bash
(
  set -euo pipefail
  unset FLAGSHIP_LOCAL_INTAKE FLAGSHIP_ORIGIN FLAGSHIP_TEST_PASSWORD
  tmp="$(mktemp -d /tmp/flagship.XXXXXXXX)"
  dest="$tmp/preview"
  node platform/flagship/browser/package-preview.mjs "$dest"
  cd "$dest"
  node server/main.ts
)
```

Open http://127.0.0.1:8787 and stop the server with Ctrl+C.
The temporary copy stays in the printed preview directory.

## Check the visitor experience

- At widths of 390, 768 and 1440 pixels, check that the page fits and that
  navigation is accessible. The menu replaces the full header below 900 pixels.
- Open a product from the directory. Reload and use Back and Forward.
  Confirm that the correct product and availability appear.
- Open Solutions, choose A new website, reset and choose again.
  Open the service and compare it with `/services/website-development`.
- Switch theme and language. Reload and verify the choices persist.
  English and Spanish are available. Privacy drafts are bilingual. The terms draft is in English. Both await owner review.
- Select Register interest. Check the closed notice and Copy email option.
  No enquiry should be submitted. The catalogue at `/api/v1/catalogue`
  should show nine products, with both checkout and acceptingEnquiries false.

The preview requests no indexing and must stay local. The separate CI
enquiry test uses fictional data and disposable PostgreSQL. A simulated CRM
can verify retry handling but cannot confirm delivery to a live provider.
