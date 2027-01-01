# Flagship batch 3 — router repair

Base: `2ec6f9bf8f5314b30a48bdb0d6332ee2e199de4b`
Branch: `flagship/public-routes`

## What was wrong in batch 2

1. `MaterialApp.router` was given `navigatorKey`, which it does not accept, and
the delegate it was given built no `Navigator` at all — so `_navigator` (used by
`_enquire` for `showDialog`) would have resolved to nothing.
2. `FlagshipRouterDelegate` extended `RouterDelegate<String>` without a
`Listenable`, so `notifyListeners()` did not exist.
3. The advertised `test/parity_test.dart` was missing from the patch.

## What batch 3 does

`lib/router.dart` (real file, committed):

- `FlagshipRouterDelegate extends RouterDelegate<String> with ChangeNotifier`,
  so `notifyListeners()` is real and the `Router` rebuilds on navigation.
- The delegate builds the `Navigator` itself and gives it the app's existing
  `navigatorKey`, so `_enquire` still reaches the overlay. `MaterialApp.router`
  no longer receives `navigatorKey`.
- `currentConfiguration` is implemented, so the URL is written back.
- One `MaterialPage` with a constant key: the page is updated in place, the
  shell keeps its `ScrollController`, and `didUpdateWidget` resets scroll to the
  top on a route change.
- `popRoute` closes a modal first, then steps back to `/`, then returns `false`
  so the browser can leave the site.
- `PathInformationParser` accepts both `/products/appforge` and
  `/#/products/appforge`.
- Unknown routes fall through `screenFor` to `NotFoundScreen`.
- `SiteShell` renders `homeBuilder` for `/` (because `screenFor` returns the
  not-found screen for `/`) and `screenFor` for everything else.
- `SiteHeader` uses the approved `assets/brand/monogram.png`, is responsive at
  900 px, keeps 44 px touch targets, and carries the theme and language
  controls on every route.
- `SiteLanguageSheet` lists English only, with a line saying other languages
  arrive as each translation is finished. No language is offered that has not
  been translated.

`test/parity_test.dart` (real file, committed): catalogue parity, URL parsing
for both deep-link forms, delegate navigation and back, a hero tile opening its
product page, theme and language controls on every route, English-only sheet.

## To apply

```
git apply --recount platform/flagship/app/docs/FLAGSHIP-BATCH-3.patch
```

`--recount` means only the context has to match, not the hunk counts. The patch
touches `lib/main.dart` (4 hunks) and `lib/content.dart` (3 hunks) and nothing
else.

## Still outstanding

- `screens.dart` still holds the superseded `FlagshipShell`, `_Header`,
  `_BrandMark`, `_NavRow`, `_NavButton`, `_MenuButton` and `_Footer`. After this
  patch nothing constructs `FlagshipShell`, so it is dead code. It is left in
  place because deleting it means re-emitting a 43 KB file through a whole-file
  write, and dead code is cheaper than a corrupted file. Remove it in a pass
  that can run `flutter analyze`.
- No deploy, no DNS, no payments, no live CRM contact, no release workflow.
