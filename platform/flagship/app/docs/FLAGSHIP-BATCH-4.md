# Flagship batch 4 — router wiring, stage parity, header overflow

Base: `d1db72e2757033a2cd74ad7304f3b60fc267ced5` on `flagship/public-routes`.

## Why a script instead of a patch

Two hand-written unified diffs for `lib/main.dart` and `lib/content.dart` failed
`git apply --check --recount`. Rather than author a third, this batch ships an
executable integration script:

```
python3 platform/flagship/app/tool/integrate_batch4.py --check   # verify only
python3 platform/flagship/app/tool/integrate_batch4.py           # write
```

It is deterministic and fails closed:

1. **Blob guard.** It refuses to run unless each input file is byte-identical to
the blob the edits were authored against:

   | file | expected blob |
   |---|---|
   | `lib/main.dart` | `a34ae129cc28976afca078777818f379258b8a75` |
   | `lib/content.dart` | `ef3ec0765146d4042390db6523ca9e13f8628197` |
   | `lib/router.dart` | `9f07a850a9f16d929c12698684f78f93ba7b3156` |

2. **Anchor guard.** Every replacement asserts its old substring occurs
exactly once. A second occurrence aborts the run.
3. **Atomicity.** Nothing is written until every edit in every file has been
checked.
4. **No collateral.** Bytes outside the listed anchors are untouched. No file
is deleted, no import is dropped.

## What it changes

### `lib/main.dart`

- `import 'router.dart';` added; the `screens.dart` import is kept.
- `_FlagshipAppState` owns a `FlagshipRouterDelegate` built on the existing
  `_navigator` key, so `_enquire` still reaches the overlay for `showDialog`.
- `_toggleTheme` moves above the router, so the appearance survives navigation.
- `dispose()` disposes the delegate.
- `MaterialApp` → `MaterialApp.router` with `routerDelegate` +
  `routeInformationParser`. `navigatorKey` is dropped from `MaterialApp.router`
  (it does not accept one); the delegate builds the `Navigator` with that key.
- `Flagship` gains `final ValueChanged<String> go`, defaulting to `_noopGo`, so
  the existing direct-constructor tests keep compiling.
- Hero tiles call `widget.go('/products/$slug')`; `onExplore` still scrolls.

### `lib/content.dart`

TrillionEngine and Education move from `in_development` to `planned`, matching
`platform/flagship/catalogue.json`. The other seven are unchanged.

### `lib/router.dart`

- Header row: below 900px the brand becomes `Flexible` and the wordmark shortens
  below 620px, so the row cannot overflow. The ≥900px branch is byte-identical
  to before. This is the 242px overflow at width 390.
- `SiteBrand` takes an optional `wordmark`, defaulting to the full string.
- The appearance, language and menu `IconButton`s get explicit
  `BoxConstraints.tightFor(width: 44, height: 44)` and zero padding, so the
  44px target is guaranteed rather than inherited.

### `test/app_routing_test.dart` (new)

App-level tests, not fake-shell tests: header fits at 360/390/768/1024/1440,
44px targets, deep link renders the named product, back returns home, unknown
route shows the not-found page, the real `FlagshipApp` boots at three widths, a
hero tile opens its product page, and the appearance survives navigation.

## Not done here

- `screens.dart` still holds the superseded `FlagshipShell`, `_Header`,
  `_BrandMark`, `_Footer`. Removing them is a separate change; nothing imports
  them once this lands, but they must be proved unused first.
- No deploy, no DNS, no payments, no live CRM contact, no release workflow.
- No merge. Awaiting independent qualification.
