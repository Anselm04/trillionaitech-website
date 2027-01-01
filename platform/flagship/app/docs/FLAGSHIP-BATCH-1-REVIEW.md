# Flagship Batch 1 — review checklist

This branch has **not been compiled**. Nothing below is a confirmed defect;
it is the ordered list of things most likely to fail `flutter analyze`, so a
reviewer can start where the risk is highest.

## Verify first

1. **`FlagshipShell.homeBuilder` handoff.**
   `homeBuilder` is typed `WidgetBuilder` (`Widget Function(BuildContext)`).
   `main.dart` passes `(BuildContext context) => Flagship(...)`. Confirm the
   closure infers to `WidgetBuilder` and not `Object`.

2. **`EnquireCallback` return type in `onPressed`.**
   `PrimaryButton(label: ..., onPressed: () => enquire(slug, name))` returns
   `Future<void>` where `VoidCallback` is expected. Dart permits this, but if
   `discarded_futures` or `unawaited_futures` is enabled in
   `analysis_options.yaml`, it becomes a lint failure. Change to
   `onPressed: () { enquire(slug, name); }` if so.

3. **`const` string interpolation in `content.dart`.**
   `privacySections` contains `'... by emailing $publicEmail.'` inside a
   `const List<Section>`. This is legal only because `publicEmail` is a
   `const String`. Confirm the analyzer agrees.

4. **Name collisions between `hero.dart` and `screens.dart`.**
   `screens.dart` declares `Eyebrow`, `Panel`, `BodyText`, `SectionHeading`,
   `BulletList`, `StageBadge`, `PrimaryButton` and `OutlineButton`. `main.dart`
   imports both `hero.dart` and `screens.dart`. If `hero.dart` declares any of
   those names, `main.dart` errors only where it *uses* an ambiguous name — it
   currently uses none of them, but confirm no collision exists.

5. **`Color.withAlpha` availability.**
   Used throughout `screens.dart` in place of the deprecated `withOpacity`.
   Confirm the pinned Flutter version provides it.

6. **`LegalScreen` named const constructors.**
   `const LegalScreen.privacy({super.key}) : isPrivacy = true;` and the
   `terms` variant. Confirm both compile and that `screenFor` can return them
   as `const`.

7. **`ExpansionTile` inside `FaqScreen`.**
   Requires a `Material` ancestor. The shell provides `Scaffold`; the test
   harness provides `Scaffold`. Confirm no "No Material widget found" error.

8. **`Scrollable.ensureVisible` with `GlobalKey`s.**
   `explore()` in `main.dart` is unchanged from base, but the scroll view it
   targets now belongs to `FlagshipShell`. Confirm the product-card keys still
   resolve after the shell change.

## Behaviour to exercise by hand

- Open `/products/appforge` directly and refresh — the product page should
  render, not the home page.
- Open `/products/nope` — should show "That page is not here".
- Tap every header item at 390 px wide — the menu button should open a sheet
  with all eleven links.
- Tap "Register interest" on a product page with the catalogue reachable and
  `acceptingEnquiries` false — should show the "not available" dialog and
  collect nothing.
- Toggle light/dark — the shell header and footer should stay legible.

## Not changed by this branch

- `lib/hero.dart`
- `assets/brand/`, `assets/cards/`
- `test/header_test.dart`, `test/hero_test.dart`
- The Node/TypeScript intake and its payment gate
