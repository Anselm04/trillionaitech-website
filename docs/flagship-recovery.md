# Flagship recovery | 1 January 2027 NZDT

Base a6b572cac18c609056bd8da9fe684ed16c37ce6b. Keep the legacy storefront, its separate paid course delivery, payment links, deployment paths and domain settings unchanged. This work is isolated under platform/flagship. Do not run billing or shipping commands for this preview.

## Recovery evidence

The existing Studio project TrillionAI Tech has a published vibepreview subdomain. The public contact screen warns that enquiries are undelivered. The staged configuration has destinationVerified true, store disabled and indexing off. HTTP success from the tracking endpoint does not demonstrate CRM receipt. Six existing marketing workflows were drafts. No end-to-end notification or opportunity has been proven.

Recovered product identifiers, display order, names, taglines and stages from Studio product-slugs.ts, products.ts and catalogue.ts. All nine remain unavailable for checkout. Studio export timed out twice. No credentials, raw environment files or live contact data belong here. The six-line header delta in docs/studio/site-header.patch is for the original Studio source only. The saved file matched after reload. Static and live preview frames disagreed about the active breakpoint, so visual qualification is still open.

The Flutter web port implements the catalogue and a conditional local intake. It is incomplete. Preserve the original graphics, route copy, product details, consultant, translations, accessibility, navigation, SEO and theme before replacing any live surface. No CRM, delivery, payments or public deployment has been enabled.

## Local qualification

From the repository root use Node 22.18+ or Node 24.

1. Run `node --test tests/flagship.test.mjs` and `node platform/flagship/server/bench.mjs`. The loopback benchmark covers catalogue reads only, including the fetch client. On Node 24, 800 requests at concurrency eight yielded about 600 requests/s, p50 9.83 ms, p95 31.47 ms, 2366 ms CPU and peak RSS 121560 KiB. Five tests passed. The injected store tests verify the HTTP protocol only.
2. In platform/flagship/app run `flutter pub get`, `flutter analyze`, `flutter test`, then `flutter build web --no-web-resources-cdn`. Review generated dependency locks before promotion. From repository root run `node platform/flagship/server/main.ts` and open http://127.0.0.1:8787. The catalogue works without a database. No intake runs by default.
3. For a disposable local PostgreSQL instance only, use an isolated database named flagship_test and a non-superuser schema owner. Apply server/schema.sql and server/schema.test.sql using psql with ON_ERROR_STOP=1. Create a restricted login flagship_intake using local secure configuration. Grant only USAGE on schema flagship and EXECUTE on function flagship.accept_lead(uuid,text,text,text,boolean,boolean) to that login. Keep these tables outside Supabase exposed schemas. Install dependencies in server and supply FLAGSHIP_TEST_PASSWORD securely. Set FLAGSHIP_ORIGIN to http://127.0.0.1:8787 and FLAGSHIP_LOCAL_INTAKE=yes only for fictional submissions. The API records a receipt and pending outbox row. Nothing sends messages.
4. Test duplicate IDs from independent sessions and restart persistence. Add durable throttling across replicas, customer identity and tenant boundaries where needed, an approved retention policy, a least-privilege CRM worker with retries, consent checks and delivery reconciliation. Review privacy and legal copy before collection. Keep paid resources disabled. No public deployment from this branch.

Flutter and PostgreSQL were unavailable for this local run. Private Actions costs have not been verified. Keep branch-only until confirmed.

## Storefront regression check

The two legacy test harnesses unconditionally assigned globalThis.crypto, which fails on Node 24 before any tests run. Preserve the runtime implementation and initialise only when absent. All 20 tests across four files then passed on Node 24.24.0. Payment callbacks use fixtures. No provider was connected or charged. No production storefront logic changed.

## Recovered catalogue artwork

All nine existing Studio product graphics were downloaded from the corresponding public catalogue cards, without regeneration. The delivered files are JPEG, 1376 × 768 each, despite the source URLs ending in .png. The files and provenance checksums are stored in app/assets/cards and app/artwork.json. Flutter uses the bundled card artwork, with a neutral fallback if an asset fails to load. Run `node --test tests/flagship-artwork.test.mjs`. Flutter rendering and overall visual parity still require SDK and browser qualification. The artwork does not imply any product is available for sale.
