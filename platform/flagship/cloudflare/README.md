# Cloudflare release package

An inert, deterministic folder for the apex routes of the flagship site. It is
assembled offline from the compiled Flutter web output and nothing in it
registers a route, binds a Worker or contacts Cloudflare.

The serving handler is **not** part of this package yet: the manifest records
`"entrypoint": null` and no Worker module is generated. That is the next step,
not something this package pretends to have.

## Assemble and verify

From `platform/flagship`, after `flutter build web` has produced
`app/build/web`:

```sh
OUT="$(mktemp -d)/flagship-cloudflare-release"
node browser/cloudflare-package.mjs "$OUT"
node browser/cloudflare-package.mjs --verify "$OUT"
```

`<destination>` must be a new path outside the source tree. `--source <root>`
points the builder at another flagship root (used by the tests).

The builder runs the existing `browser/package-preview.mjs` into a throwaway
directory and carries over **only** its `app/build/web` contents, so the skip
rules (source maps, debug artefacts, dotfiles) and the input checks are the same
ones the preview uses. It then:

- refuses symlinks, secret-looking names, server output (`.ts`, `.tsx`, `.sql`,
  `.sh`), debug directories, source maps, dotfiles and any staged path that
  collides with a release path;
- requires `index.html`, `main.dart.js` and `flutter_bootstrap.js`;
- calls `prepareApexHomepage()` from `browser/domain-plan.mjs` on the staged
  shell and writes the result as `app/build/web/index.html`;
- validates the inventory with `planRoutes({ pages: ['/'], files })` and checks
  that `/` is claimed, `/index.html` stays with the existing handler and an
  unknown `/api/v1/...` path is rejected;
- copies `domain-plan.mjs` and `storefront-entry.mjs` unchanged;
- writes `release-manifest.json` with the path, size and SHA-256 of every file
  plus the fixed route inventory.

## What is in the package

| Path | Notes |
|---|---|
| `app/build/web/**` | compiled output, `index.html` replaced by the prepared apex shell |
| `domain-plan.mjs` | routing plan, unchanged copy |
| `storefront-entry.mjs` | bookmark bridge, unchanged copy |
| `release-manifest.json` | hashes, sizes, fixed inventory |

`server/`, `outbox/`, `docs/`, `tests/`, catalogue files and every dotfile stay
behind. No database, no Fly.io origin and no secret is included.

## Fixed route inventory

- `/` — the prepared apex homepage (canonical, `og:image`, `summary_large_image`,
  `noindex,nofollow` retained).
- `/index.html` — **reserved**: stays with the existing shop handler.
- `/domain-plan.mjs`, `/storefront-entry.mjs` — the two modules.
- every other compiled file under `app/build/web` — listed in
  `routes.files` and in the manifest.
- `/api/v1/...` — unknown paths are rejected by the plan, never forwarded to a
  sales endpoint.

## Missing bindings before anything can be served

1. A Worker entrypoint that wraps the existing handler and calls the release
   handler (deferred; `entrypoint` is `null`).
2. The `FLAGSHIP_ASSETS` assets binding pointing at `app/build/web`.
3. A `wrangler` configuration that selects that entrypoint — the existing
   `wrangler.jsonc` is untouched.

Until those exist the package is only a folder of files with a manifest.

## CI job steps

Add these after the existing Flutter build and checks, in the same job, so the
artifact is assembled from the real compiled output:

```yaml
      - name: Assemble the Cloudflare release package
        working-directory: platform/flagship
        run: |
          OUT="$RUNNER_TEMP/flagship-cloudflare-release"
          rm -rf "$OUT"
          node browser/cloudflare-package.mjs "$OUT"
          node browser/cloudflare-package.mjs --verify "$OUT"

      - name: Upload the Cloudflare release package
        uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02
        with:
          name: flagship-cloudflare-release
          path: ${{ runner.temp }}/flagship-cloudflare-release
          retention-days: 1
          if-no-files-found: error
```

Only the clean output folder and its manifest are uploaded. The folder is
created under `$RUNNER_TEMP`, outside the repository, so the builder's
"destination outside the source tree" rule holds.

## Rollback

Nothing is deployed by this package, so rollback means discarding the folder.
Once a Worker is built from it, the cutover is reversible because the existing
handler is untouched: keep the previous `wrangler.jsonc` entrypoint and the
previous deployment, and route `/` back to it. `/index.html` and every protected
path never left the existing handler.

## Not verified

No Cloudflare account, zone, DNS record, binding or deployment was touched, and
no external host is qualified by these offline checks.
