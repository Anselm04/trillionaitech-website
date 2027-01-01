# Flagship batch 2 — routing, brand asset, stage parity

Branch `flagship/public-routes`. Base `62c9337aa829f5b1529b77a0dec285c5050b538f`.

## What is in this commit

| Path | State |
|---|---|
| `lib/router.dart` | new — URL routing, shell, header, footer |
| `docs/FLAGSHIP-BATCH-2.patch` | new — exact diff for the two existing files plus the new test |
| `docs/FLAGSHIP-BATCH-2.md` | new — this note |

`lib/screens.dart` is **not** modified by this commit.

## Apply the patch

From the repository root:

```
git apply --recount docs/FLAGSHIP-BATCH-2.patch
```

From `platform/flagship/app` (strip the four leading path components):

```
git apply --recount -p4 ../../docs/FLAGSHIP-BATCH-2.patch
```

`--recount` ignores the hunk line counts, so only the context has to match.

## What the patch does

1. **`lib/main.dart`** — `MaterialApp` becomes `MaterialApp.router` with
   `FlagshipRouterDelegate` and `PathInformationParser`; the theme toggle moves
   above the router so the choice survives navigation; `Flagship` gains `go` and
   the hero tiles open `/products/<slug>` instead of scrolling to the grid.
   `onExplore` still scrolls, so Explore is unchanged.
2. **`lib/content.dart`** — TrillionEngine and TrillionAI Education become
   `planned` / `Planned`, matching `platform/flagship/catalogue.json`. The other
   seven stay `in_development`.
3. **`test/parity_test.dart`** — new: catalogue↔`content.dart` stage parity,
   stage-label parity, the exact planned set, URL parsing for path and hash deep
   links, delegate navigation/back behaviour, a hero tile opening its product
   page, the theme and language controls present on every route, and the
   language sheet offering English only.

## Why a patch and not direct commits

The connector writes whole files. `lib/screens.dart` is 43 KB and `lib/main.dart`
17 KB of generated source; re-emitting them blind risks silent corruption with no
way to check. This patch is byte-exact and applies with one command, after which
CI compiles and tests it.

## Known follow-up

`lib/screens.dart` still contains the previous `FlagshipShell`, `_Header`,
`_BrandMark`, `_MenuButton` and `_Footer`. They are public or referenced by the
old shell, so the analyzer stays clean, but they are now superseded by
`lib/router.dart` and should be deleted in the next pass.

## Not done

No deploy, no DNS, no payments, no live CRM contact, no release workflow.
