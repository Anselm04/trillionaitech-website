# Locale UI integration

`tool/apply_locale_ui.py` wires the locale foundation into the app. It is a
script rather than a set of whole-file replacements because the files it edits
(`screens.dart` is 43 KB) are too large to rewrite safely by hand, and a
whole-file write of a file I cannot compile is the riskier option.

## Running it

```sh
cd platform/flagship/app
python3 tool/apply_locale_ui.py --check   # report, change nothing
python3 tool/apply_locale_ui.py           # apply
```

`--check` exits non-zero when a file has moved away from the base it was
authored against, so it is safe to run in CI as a drift guard.

## Guarantees

- **SHA-256 precondition per file.** The script refuses to touch a file whose
  hash is not the base it was authored against. It will not silently apply a
  stale edit to a file someone else has changed.
- **Exactly-once anchors.** Every replacement names an anchor that must occur
  exactly once. Zero matches or two matches is a hard error, not a guess.
- **Idempotent.** A replacement already applied is skipped, so re-running is
  safe.
- **No deletions.** Every edit is an insertion or a same-purpose substitution.
  No test is removed and no safeguard is weakened.

## What it changes

| File | Change |
| --- | --- |
| `lib/i18n/es_strings.dart` | Adds `esHero` (hero copy), `close` action and the `languageNotSaved` accessibility label. |
| `lib/i18n/strings.dart` | Adds `hero(key, english)` to `SiteStrings`. |
| `lib/hero.dart` | Hero copy resolved through the scope; product tiles and stage labels translated. |
| `lib/router.dart` | Language button and sheet read the registry and switch language; nav labels and theme tooltip translated. |
| `lib/main.dart` | `LocaleScope` above `MaterialApp.router`; enquiry dialog labels, consent, status and errors translated. |
| `lib/screens.dart` | Back links and the not-found heading translated. |
| `test/parity_test.dart` | The language sheet test now asserts every published language instead of English only. |

## Deliberately not translated

- **Legal pages.** Privacy and terms stay in English. A machine translation of a
  legal document is worse than an honest English one, and the draft still needs
  owner review. The footer keeps the English label.
- **Product names and the brand identifier.** These are identifiers. Translating
  them would make the page disagree with the catalogue.
- **Product stages.** The catalogue remains authoritative: seven in development,
  two planned. Only the wording of the badge is translated.

## After running

```sh
flutter analyze
flutter test
```

The new tests (`test/locale_choice_test.dart`, `test/locale_switch_test.dart`)
need the script applied before they compile, because they exercise
`SiteStrings.hero` and `LocaleScope`.
