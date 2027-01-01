# Flagship Batch 1 — public routes in the Flutter app

**Status: authored and inspected, not compiled.** No Dart or Flutter toolchain
was available where this was written, so `flutter analyze`, `flutter test` and
`flutter build web` have **not** been run. Everything under "Verified by
inspection" was checked by reading the files back from the branch. Nothing
under "Not verified" has been executed.

## Repository state

- Repo: `Anselm04/trillionaitech-website`
- Base: `main` at `930408456f1386f3438c03b395ed391fa8ddc713`
- Branch: `flagship/public-routes`, created from that exact commit
- No other repository touched. Nothing deployed or published.

### Commits

| Commit | Change |
| --- | --- |
| `969e6fcb55a50f3bf1c1364f033f3fff34be0d68` | add `lib/content.dart` |
| `9c3f7c88af784ac7c12bbd4cafd1e5378591c193` | add `lib/screens.dart` |
| `386ffbab46a707e73ecdcb596bb3acc333dfff11` | modify `lib/main.dart` |
| `f9f65046c287cef5e60f06f085b85580d59978ee` | add `test/routes_test.dart` + docs |
| this commit | update docs with inspection findings |

## File manifest

Added:

- `platform/flagship/app/lib/content.dart` — blob `ef3ec0765146d4042390db6523ca9e13f8628197`, 27,077 B
- `platform/flagship/app/lib/screens.dart` — blob `56d669cd2520d3978e4e199a2caaf6116793ced4`, 42,934 B
- `platform/flagship/app/test/routes_test.dart` — blob `0fcebff756b9b0db60f3d7231abd7eec03f6ea3e`, 4,409 B
- `platform/flagship/app/docs/FLAGSHIP-BATCH-1.md`
- `platform/flagship/app/docs/FLAGSHIP-BATCH-1-REVIEW.md`

Modified:

- `platform/flagship/app/lib/main.dart` — blob `a34ae129cc28976afca078777818f379258b8a75`, 17,108 B

Deleted: **none.** No existing file was removed or renamed.

Untouched: `lib/hero.dart` (blob `eb4f578dec043c88a3960abb85642629efd78129`),
`test/header_test.dart`, `test/hero_test.dart`, `assets/`, `pubspec.yaml`.

## What the change does

`content.dart` is the single source of truth for public copy: nine products,
eight services, twenty industries, six portfolio concepts, five FAQs, ten
lifecycle stages, about copy, oversight notes and draft legal sections. No
product is described as available, priced, certified or released, and no
release date is stated.

`screens.dart` adds `FlagshipShell` (header, footer, route frame),
`normalisePath`, `initialPath`, `screenFor` and fourteen screens: ecosystem,
products, product detail, services, service detail, solutions, industries,
portfolio, about, FAQ, contact, legal (privacy and terms) and not-found.

`main.dart` now mounts `FlagshipShell` instead of a bare `Scaffold`. The home
page returns content only, so it composes inside the shell's single scroll view
rather than nesting a second one. `loadCatalogue()` is shared by the home page
and the enquiry gate so both read the same `acceptingEnquiries` flag.

## Verified by inspection

Read back from the branch, not assumed:

1. **No duplicate top-level names.** `hero.dart` declares only `productSlugs`
   and `HeroPanel`. `content.dart`, `screens.dart` and `main.dart` share no
   top-level identifier with each other or with `hero.dart`. The collision risk
   flagged in the first draft of the review checklist does not exist.
2. **Shell wiring matches.** `FlagshipShell` requires `homeBuilder` and
   `enquire`; `main.dart` passes both. `_path = initialPath()` runs in
   `initState`, so deep links and refreshes resolve.
3. **Hero wiring matches.** `HeroPanel` requires `onExplore`, `onBuild` and
   `onProduct`; `main.dart` passes all three.
4. **Screen constructors match `screenFor`.** `ProductScreen(product:, go:,
   enquire:)`, `ServiceScreen(service:, go:, enquire:)`,
   `ContactScreen(enquire:)`, `EcosystemScreen(go:)` and the rest all match
   their call sites.
5. **Monogram asset path confirmed.** `hero.dart` loads
   `assets/brand/monogram.png` and `assets/brand/hero.jpg`, so those paths are
   correct in `pubspec.yaml`.

## Not verified

- `flutter analyze` — never run. This is the gate that matters.
- `flutter test` — never run. `test/routes_test.dart` is written but unexecuted.
- `flutter build web` — never run.
- Any rendering at any width. No renderer was available.

## Known gaps

1. **Hero product tiles do not open product pages.** `main.dart` passes
   `onProduct: explore`, so tapping a tile scrolls to the products grid instead
   of navigating to `/products/<slug>`. The cause is structural: `homeBuilder`
   is a `WidgetBuilder` (`Widget Function(BuildContext)`), so the shell cannot
   hand its `go` callback to the home page. Fixing it means changing
   `homeBuilder` to `Widget Function(BuildContext, ValueChanged<String>)` in
   `screens.dart` and updating the one call site in `main.dart`. Left undone
   deliberately: no line-patch tool was available, and re-sending 43 KB of
   correct code to change one signature risked corrupting it.
2. **Stage labels disagree between hero and product pages.** `hero.dart`
   renders "Planned" for `education` and `trillionengine` and "In development"
   for the other seven. `content.dart` labels all nine "In development". Both
   are honest — neither claims availability — but they should match. Owner to
   decide which is correct for those two.
3. **Shell header mark is drawn, not the asset.** `_BrandMark` renders a gold
   "TA" tile. The approved `assets/brand/monogram.png` is used by `hero.dart`
   and `BrandBar`. Swapping is a one-line change in `_BrandMark`.
4. **No URL bar changes.** Routing lives in `FlagshipShell` state, so in-app
   navigation does not rewrite the address. Deep links and refreshes work;
   back/forward does not.
5. **Legal pages are drafts**, labelled as such in the body copy.
6. **English only** on the new routes. The existing language selector is
   untouched.

## Preserved

- `lib/hero.dart` — byte-identical.
- `assets/brand/`, `assets/cards/` — untouched.
- `test/header_test.dart`, `test/hero_test.dart` — untouched.
- Node/TypeScript PostgreSQL intake: `endpoint('catalogue')`,
  `endpoint('enquiries')`, `freshId()` de-duplication.
- Fail-closed payment gate: `checkout != false` rejected in `loadCatalogue`;
  the enquiry dialog opens only when `acceptingEnquiries == true`.
- Consent: the "reply about this enquiry only" checkbox is still required and
  `marketing` is sent as `false`.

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
through a compiler. `test/routes_test.dart` renders every published route, all
nine product pages, all eight service pages, both not-found paths and the
products page at 390, 768 and 1440 px.
