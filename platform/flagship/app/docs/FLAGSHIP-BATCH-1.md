# Flagship Batch 1 — public routes in the Flutter app

**Status: authored, not compiled.** No Dart or Flutter toolchain was available
in the environment where this was written, so `flutter analyze`, `flutter test`
and `flutter build web` have **not** been run against this branch. Every claim
below describes code that was written, not code that was verified. Run the
commands in "How to verify" before merging.

## Repository state

- Repo: `Anselm04/trillionaitech-website`
- Base: `main` at `930408456f1386f3438c03b395ed391fa8ddc713`
- Branch: `flagship/public-routes`, created from that exact commit
- No other repository was touched. Nothing was deployed or published.

### Commits on the branch

| Commit | Change |
| --- | --- |
| `969e6fcb55a50f3bf1c1364f033f3fff34be0d68` | add `lib/content.dart` |
| `9c3f7c88af784ac7c12bbd4cafd1e5378591c193` | add `lib/screens.dart` |
| `386ffbab46a707e73ecdcb596bb3acc333dfff11` | modify `lib/main.dart` |
| this commit | add `test/routes_test.dart` and these docs |

## File manifest

Added:

- `platform/flagship/app/lib/content.dart`
- `platform/flagship/app/lib/screens.dart`
- `platform/flagship/app/test/routes_test.dart`
- `platform/flagship/app/docs/FLAGSHIP-BATCH-1.md`
- `platform/flagship/app/docs/FLAGSHIP-BATCH-1-REVIEW.md`

Modified:

- `platform/flagship/app/lib/main.dart`

Deleted: **none.** No existing file was removed or renamed.

## What the change does

`content.dart` is the single source of truth for public copy: nine products
(each with an honest stage label), eight services, twenty industries, six
portfolio concepts, five FAQs, ten lifecycle stages, about copy, oversight
notes and draft legal sections. No product is described as available, priced,
certified or released, and no release date is stated.

`screens.dart` adds `FlagshipShell` (header, footer, route frame),
`normalisePath`, `initialPath`, `screenFor` and fourteen screens: ecosystem,
products, product detail, services, service detail, solutions, industries,
portfolio, about, FAQ, contact, legal (privacy and terms) and not-found.

`main.dart` now mounts `FlagshipShell` instead of a bare `Scaffold`. The home
page returns content only, so it composes inside the shell's single scroll
view rather than nesting a second one. `loadCatalogue()` is shared by the home
page and the enquiry gate so both read the same `acceptingEnquiries` flag.

## Preserved

- `lib/hero.dart` — untouched. The approved hero is unchanged.
- `assets/brand/` and `assets/cards/` — untouched. The gold monogram and all
  nine product graphics are still referenced.
- `test/header_test.dart` and `test/hero_test.dart` — untouched.
- The Node/TypeScript PostgreSQL intake (`endpoint('catalogue')`,
  `endpoint('enquiries')`, `freshId()` request de-duplication).
- The fail-closed payment gate: `checkout != false` is rejected by
  `loadCatalogue`, and the enquiry dialog only opens when
  `acceptingEnquiries == true`.
- Consent: the enquiry dialog still requires the "reply about this enquiry
  only" checkbox, and `marketing` is sent as `false`.

## How to verify

```bash
cd platform/flagship/app
git checkout flagship/public-routes
flutter pub get
flutter analyze
flutter test
flutter build web
```

`flutter analyze` is the gate that matters most: none of this Dart has been
through a compiler. `test/routes_test.dart` renders every published route,
all nine product pages, all eight service pages, both not-found paths and the
products page at 390, 768 and 1440 px.

## Known deviations and remaining gaps

1. **Shell header mark.** `_BrandMark` in `screens.dart` draws a gold "TA"
   tile rather than loading `assets/brand/monogram.png`. The approved asset is
   still used by `BrandBar` in `main.dart`. Swapping the drawn tile for
   `Image.asset('assets/brand/monogram.png', ...)` is a one-line change once
   the asset path is confirmed against `pubspec.yaml`.
2. **No URL bar changes.** Routing is held in `FlagshipShell` state, so
   in-app navigation does not rewrite the browser address. Deep links and
   refreshes resolve correctly through `initialPath()`; back/forward does not.
   Moving to `Router`/`RouteInformationParser` is the follow-up if shareable
   per-page URLs are required.
3. **Home page copyright line removed.** The shell footer prints
   `© <current year> TrillionAI Tech`, so the duplicate line at the bottom of
   the home page was dropped to avoid printing it twice.
4. **Legal pages are drafts.** Both are labelled as drafts in the body copy and
   need owner review before publication.
5. **No multilingual coverage on the new routes.** Copy is English only. The
   existing language selector is untouched.
6. **Consultation wording.** The contact screen states that no time is
   reserved until confirmed directly, and offers the public email. It does not
   claim a calendar booking exists.

## Owner decisions still required

- Confirm the Flutter/Dart version CI uses, so `flutter analyze` results are
  reproducible.
- Confirm whether per-page browser URLs are required (gap 2).
- Review the draft privacy and terms copy.
- Confirm the product stage labels are accurate for each of the nine products.
