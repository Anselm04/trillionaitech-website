# Flagship Batch 1 — review checklist

This branch has **not been compiled**. Nothing here is a confirmed defect. The
first section lists the constructs most likely to fail `flutter analyze`; the
second lists behaviour to exercise by hand.

## Verify first

1. **`FlagshipShell.homeBuilder` handoff.**
   `homeBuilder` is typed `WidgetBuilder` (`Widget Function(BuildContext)`).
   `main.dart` passes `(BuildContext context) => Flagship(...)`. Confirm the
   closure infers to `WidgetBuilder` and not `Object`.

2. **`EnquireCallback` return type in `onPressed`.**
   `PrimaryButton(label: ..., onPressed: () => enquire(slug, name))` returns
   `Future<void>` where `VoidCallback` is expected. Dart permits this, but if
   `discarded_futures` or `unawaited_futures` is enabled in
   `analysis_options.yaml` it becomes a lint failure. Change to
   `onPressed: () { enquire(slug, name); }` if so.

3. **`const` string interpolation in `content.dart`.**
   `privacySections` contains `'... by emailing $publicEmail.'` inside a
   `const List<Section>`. Legal only because `publicEmail` is a `const String`.
   Confirm the analyzer agrees.

4. **`Color.withAlpha` availability.**
   Used throughout `screens.dart` in place of the deprecated `withOpacity`.
   Confirm the pinned Flutter version provides it.

5. **`LegalScreen` named const constructors.**
   `const LegalScreen.privacy({super.key}) : isPrivacy = true;` and the `terms`
   variant. Confirm both compile and that `screenFor` can return them as
   `const`.

6. **`ExpansionTile` inside `FaqScreen`.**
   Requires a `Material` ancestor. The shell provides `Scaffold`; the test
   harness provides `Scaffold`. Confirm no "No Material widget found" error.

7. **`Scrollable.ensureVisible` with `GlobalKey`s.**
   `explore()` in `main.dart` is unchanged from base, but the scroll view it
   targets now belongs to `FlagshipShell`. Confirm the product-card keys still
   resolve after the shell change.

## Resolved by inspection — no action needed

- **Name collisions between `hero.dart` and `screens.dart`.** `hero.dart`
  declares only `productSlugs` and `HeroPanel`. No overlap with `Eyebrow`,
  `Panel`, `BodyText`, `SectionHeading`, `BulletList`, `StageBadge`,
  `PrimaryButton` or `OutlineButton`.
- **Monogram asset path.** `assets/brand/monogram.png` is confirmed correct by
  its use in `hero.dart`.
- **Shell and hero constructor arguments.** All call sites match their
  declarations.

## Behaviour to exercise by hand

- Open `/products/appforge` directly and refresh — the product page should
  render, not the home page.
- Open `/products/nope` — should show "That page is not here".
- Tap every header item at 390 px wide — the menu button should open a sheet
  with all eleven links.
- Tap "Register interest" on a product page with the catalogue reachable and
  `acceptingEnquiries` false — should show the "not available" dialog and
  collect nothing.
- Tap a hero product tile — currently scrolls to the products grid rather than
  opening the product page. See gap 1 in `FLAGSHIP-BATCH-1.md`.
- Toggle light/dark — the shell header and footer should stay legible.

## Not changed by this branch

- `lib/hero.dart`
- `assets/brand/`, `assets/cards/`
- `test/header_test.dart`, `test/hero_test.dart`
- `pubspec.yaml`
- The Node/TypeScript intake and its payment gate
