#!/usr/bin/env python3
"""Wire the locale foundation into the flagship Flutter app.

Deterministic and guarded.

Guards, in order:

1. **Preflight.** The script checks that every `SiteStrings` member it calls
   actually exists in `lib/i18n/strings.dart`. If one is missing it stops and
   names it, rather than emitting Dart that will not compile.
2. **Exactly-once anchors.** Every replacement names an anchor that must occur
   exactly once. Zero matches or two matches is a hard error, not a guess.
3. **Idempotent.** A replacement already applied is skipped, so re-running is
   safe.
4. **No deletions.** Every edit is an insertion or a same-purpose substitution.

Usage:

    python3 tool/apply_locale_ui.py --verify   # preflight + anchor check only
    python3 tool/apply_locale_ui.py            # apply
    python3 tool/apply_locale_ui.py --record   # apply, then print hashes to pin
"""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path

APP = Path(__file__).resolve().parents[1]

# Members of SiteStrings this script calls. Checked before anything is written.
REQUIRED_STRINGS_MEMBERS = (
    "String nav(",
    "String hero(",
    "String stage(",
    "String a11y(",
    "String action(",
    "String enquiry(",
    "String heading(",
    "String get languageName",
    "bool get isTranslated",
)

# ---------------------------------------------------------------- es_strings

ES_ACTIONS_ANCHOR = "const Map<String, String> esActions = <String, String>{"

ES_A11Y_ANCHOR = "  'requiredField': 'campo obligatorio',\n};"

ES_TAIL_ANCHOR = """String esCharactersRemaining(int remaining) {
  if (remaining == 1) return 'queda 1 carácter';
  if (remaining <= 0) return 'quedan 0 caracteres';
  return 'quedan $remaining caracteres';
}"""

ES_HERO = ES_TAIL_ANCHOR + """

/// Home page hero copy.
///
/// The brand identifier and the product names are not here: they are
/// identifiers, and translating them would make the page disagree with the
/// catalogue and with every other surface that names a product.
const Map<String, String> esHero = <String, String>{
  'attention1': 'Usted describe el negocio de sus sueños.',
  'attention2': 'Nuestra IA lo construye, lo gestiona y lo hace crecer.',
  'headline1': 'Cualquier negocio.',
  'headline2': 'Toda ambición.',
  'headlineItalic': 'Un ecosistema inteligente.',
  'supporting':
      'Díganos en lenguaje sencillo qué quiere lograr. Desde la creación y el marketing hasta la gestión y la automatización, todo su ecosistema de negocio trabaja en conjunto.',
  'closing': 'Desde su primera idea hasta una empresa global.',
  'primaryCta': 'Construir mi negocio',
  'secondaryCta': 'Explorar el ecosistema',
  'appforgeTagline': 'Sitios web, aplicaciones y software a medida',
};

/// Product availability wording.
///
/// The stages themselves are not translated here: the catalogue stays the
/// single source of truth for which product is in development and which is
/// planned. Only the badge wording is localised.
const Map<String, String> esStage = <String, String>{
  'inDevelopment': 'En desarrollo',
  'planned': 'Planificado',
};"""

# ------------------------------------------------------------------- strings

STRINGS_A11Y = """  /// Accessibility labels. Screen-reader text is content, so it is translated
  /// through the same path as everything else.
  String a11y(String key, String english) => _pick(esA11y, key, english);"""

STRINGS_HERO = STRINGS_A11Y + """

  /// Home page hero copy. Brand identifiers are never translated, so only the
  /// sentences around them are looked up here.
  String hero(String key, String english) => _pick(esHero, key, english);

  /// Product availability wording. The stage itself comes from the catalogue;
  /// this only localises the badge.
  String stage(String key, String english) => _pick(esStage, key, english);"""

# ---------------------------------------------------------------------- hero

HERO_IMPORTS_OLD = "import 'package:flutter/material.dart';"
HERO_IMPORTS_NEW = """import 'package:flutter/material.dart';

import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';"""

HERO_COPY_OLD = "  Widget _copy(BuildContext context, bool compact) => Column("
HERO_COPY_NEW = """  Widget _copy(BuildContext context, bool compact) =>
      _copyFor(LocaleScope.stringsOf(context), compact);

  /// The hero copy for one language.
  ///
  /// English is passed in at each call site rather than duplicated in a
  /// translation file, so a missing Spanish line shows the English sentence
  /// instead of a blank.
  Widget _copyFor(SiteStrings s, bool compact) => Column("""

HERO_ATTENTION_OLD = (
    "      Text('You describe your dream business.\\nOur AI builds it, runs it and grows it.',"
)
HERO_ATTENTION_NEW = (
    "      Text('${s.hero('attention1', 'You describe your dream business.')}\\n"
    "${s.hero('attention2', 'Our AI builds it, runs it and grows it.')}',"
)

HERO_HEADLINE_OLD = "      Semantics(header:true,child:Text('Any business.\\nEvery ambition.',"
HERO_HEADLINE_NEW = (
    "      Semantics(header:true,child:Text('${s.hero('headline1', 'Any business.')}\\n"
    "${s.hero('headline2', 'Every ambition.')}',"
)

HERO_ITALIC_OLD = (
    "      Text('One intelligent ecosystem.',style:TextStyle(color:Colors.white,fontSize:compact?29:43,"
)
HERO_ITALIC_NEW = (
    "      Text(s.hero('headlineItalic', 'One intelligent ecosystem.'),"
    "style:TextStyle(color:Colors.white,fontSize:compact?29:43,"
)

HERO_SUPPORTING_OLD = (
    "      const Text('Tell our AI what you want to achieve in plain language. From creation and marketing to management and automation, your entire business ecosystem works together.',"
)
HERO_SUPPORTING_NEW = (
    "      Text(s.hero('supporting', 'Tell our AI what you want to achieve in plain language. From creation and marketing to management and automation, your entire business ecosystem works together.'),"
)

HERO_CLOSING_OLD = "      const Text('From your first idea to a global enterprise.',"
HERO_CLOSING_NEW = (
    "      Text(s.hero('closing', 'From your first idea to a global enterprise.'),"
)

HERO_PRIMARY_OLD = "          child:const Text('Build My Business')),"
HERO_PRIMARY_NEW = "          child:Text(s.hero('primaryCta', 'Build My Business'))),"

HERO_SECONDARY_OLD = "          child:const Text('Explore the Ecosystem')),"
HERO_SECONDARY_NEW = "          child:Text(s.hero('secondaryCta', 'Explore the Ecosystem'))),"

HERO_NETWORK_OLD = """  Widget _network(BuildContext context) => LayoutBuilder(builder:(context,box) {
    final scale=MediaQuery.textScalerOf(context).scale(14);"""
HERO_NETWORK_NEW = """  Widget _network(BuildContext context) => LayoutBuilder(builder:(context,box) {
    final SiteStrings s = LocaleScope.stringsOf(context);
    final scale=MediaQuery.textScalerOf(context).scale(14);"""

HERO_STAGE_OLD = (
    "                  if(slug.isNotEmpty) Text(slug=='education'||slug=='trillionengine'?'Planned':'In development',"
)
HERO_STAGE_NEW = (
    "                  if(slug.isNotEmpty) Text(slug=='education'||slug=='trillionengine'"
    "?s.stage('planned','Planned'):s.stage('inDevelopment','In development'),"
)

HERO_TAGLINE_OLD = (
    "          subtitle:const Text('Websites, apps and custom software',style:TextStyle(color:Color(0xffe3e7ed))),"
)
HERO_TAGLINE_NEW = (
    "          subtitle:Text(s.hero('appforgeTagline','Websites, apps and custom software'),"
    "style:const TextStyle(color:Color(0xffe3e7ed))),"
)

# -------------------------------------------------------------------- router

ROUTER_IMPORTS_OLD = "import 'content.dart';\nimport 'screens.dart';"
ROUTER_IMPORTS_NEW = """import 'content.dart';
import 'i18n/locale_scope.dart';
import 'i18n/locales.dart';
import 'i18n/strings.dart';
import 'screens.dart';"""

ROUTER_NAVROW_OLD = """class _NavRow extends StatelessWidget {
  const _NavRow({required this.current, required this.go});"""
ROUTER_NAVROW_NEW = """/// Maps a route to its translation key.
///
/// The key is separate from the path so the URL stays stable while the label
/// changes language. An unknown path falls through to the English label.
String _navKeyFor(String path) => switch (path) {
      '/ecosystem' => 'ecosystem',
      '/products' => 'products',
      '/services' => 'services',
      '/solutions' => 'solutions',
      '/industries' => 'industries',
      '/portfolio' => 'portfolio',
      '/about' => 'about',
      '/faq' => 'faq',
      '/contact' => 'contact',
      _ => '',
    };

class _NavRow extends StatelessWidget {
  const _NavRow({required this.current, required this.go});"""

ROUTER_NAVLABEL_OLD = """          for (final NavItem item in navRoutes)
            _NavButton(
              label: item.label,"""
ROUTER_NAVLABEL_NEW = """          for (final NavItem item in navRoutes)
            _NavButton(
              label: LocaleScope.stringsOf(context)
                  .nav(_navKeyFor(item.path), item.label),"""

ROUTER_MENULABEL_OLD = """                  for (final NavItem item in navRoutes)
                    ListTile(
                      title: Text(item.label),"""
ROUTER_MENULABEL_NEW = """                  for (final NavItem item in navRoutes)
                    ListTile(
                      title: Text(LocaleScope.stringsOf(context)
                          .nav(_navKeyFor(item.path), item.label)),"""

ROUTER_THEME_OLD = """    final bool dark = Theme.of(context).brightness == Brightness.dark;
    return IconButton(
      onPressed: onPressed,"""
ROUTER_THEME_NEW = """    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final SiteStrings s = LocaleScope.stringsOf(context);
    return IconButton(
      onPressed: onPressed,"""

ROUTER_TOOLTIP_OLD = """      tooltip:
          dark ? 'Switch to light appearance' : 'Switch to dark appearance',"""
ROUTER_TOOLTIP_NEW = """      tooltip: dark
          ? s.a11y('switchToLight', 'Switch to light appearance')
          : s.a11y('switchToDark', 'Switch to dark appearance'),"""

ROUTER_BUTTON_OLD = """/// Opens the language sheet.
class SiteLanguageButton extends StatelessWidget {
  const SiteLanguageButton({super.key});

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: 'Language: English',
        constraints: const BoxConstraints.tightFor(width: 44, height: 44),
        padding: EdgeInsets.zero,
        onPressed: () => showModalBottomSheet<void>(
          context: context,
          showDragHandle: true,
          builder: (BuildContext sheet) => const SiteLanguageSheet(),
        ),
        icon: const Icon(Icons.translate),
      );
}"""
ROUTER_BUTTON_NEW = """/// Opens the language sheet.
class SiteLanguageButton extends StatelessWidget {
  const SiteLanguageButton({super.key});

  @override
  Widget build(BuildContext context) {
    final SiteStrings s = LocaleScope.stringsOf(context);
    return IconButton(
      tooltip: '${s.a11y('changeLanguage', 'Language')}: ${s.languageName}',
      constraints: const BoxConstraints.tightFor(width: 44, height: 44),
      padding: EdgeInsets.zero,
      onPressed: () => showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        builder: (BuildContext sheet) => const SiteLanguageSheet(),
      ),
      icon: const Icon(Icons.translate),
    );
  }
}"""

ROUTER_SHEET_OLD = """/// The languages the site actually publishes.
///
/// Only English is listed. Translating the site is real work, and offering a
/// language that has not been translated would be a promise the site cannot
/// keep, so this list grows only when a translation ships.
class SiteLanguageSheet extends StatelessWidget {
  const SiteLanguageSheet({super.key});

  @override
  Widget build(BuildContext context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text('Language', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 4),
              const Text(
                  'Only English is published so far. Other languages are added '
                  'as each translation is finished.'),
              const SizedBox(height: 12),
              ListTile(
                key: const ValueKey<String>('language-en'),
                leading: const Icon(Icons.check),
                title: const Text('English'),
                subtitle: const Text('New Zealand'),
                selected: true,
                onTap: () => Navigator.of(context).maybePop(),
              ),
            ],
          ),
        ),
      );
}"""
ROUTER_SHEET_NEW = """/// The languages the site actually publishes.
///
/// The list comes from `supportedLocales`, the same registry the lookup layer
/// and the preference layer use, so the picker cannot offer a language the site
/// cannot render. Choosing one switches the page immediately and remembers the
/// choice; if storage refuses, the page still switches for this visit and the
/// sheet says so rather than pretending it was saved.
class SiteLanguageSheet extends StatelessWidget {
  const SiteLanguageSheet({super.key});

  @override
  Widget build(BuildContext context) {
    final LocaleController controller = LocaleScope.of(context);
    final SiteStrings s = controller.strings;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(s.a11y('changeLanguage', 'Language'),
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 4),
            Text(
                s.isTranslated
                    ? 'Interface and page copy are translated. Legal pages stay in English until reviewed.'
                    : 'English is the source language. Spanish is translated; legal pages stay in English until reviewed.'),
            const SizedBox(height: 12),
            for (final LocaleOption option in supportedLocales)
              ListTile(
                key: ValueKey<String>('language-${option.code}'),
                leading: Icon(option.code == controller.code
                    ? Icons.check
                    : Icons.translate),
                title: Text(option.name),
                subtitle: Text(option.englishName),
                selected: option.code == controller.code,
                onTap: () async {
                  final ScaffoldMessengerState? messenger =
                      ScaffoldMessenger.maybeOf(context);
                  final NavigatorState navigator = Navigator.of(context);
                  final bool saved = await controller.select(option.code);
                  navigator.maybePop();
                  if (!saved) {
                    messenger?.showSnackBar(SnackBar(
                        content: Text(controller.strings.a11y(
                            'languageNotSaved',
                            'Language changed for this visit only.'))));
                  }
                },
              ),
          ],
        ),
      ),
    );
  }
}"""

# ---------------------------------------------------------------------- main

MAIN_IMPORTS_OLD = "import 'package:flutter/material.dart';"
MAIN_IMPORTS_NEW = """import 'package:flutter/material.dart';

import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';"""

MAIN_STATE_OLD = "class _FlagshipAppState extends State<FlagshipApp> {"
MAIN_STATE_NEW = """class _FlagshipAppState extends State<FlagshipApp> {
  /// The live language choice.
  ///
  /// Created once and restored lazily: `restore()` is async, so it cannot run
  /// in a field initialiser, and the cache keeps it from running twice.
  LocaleController? _localeCache;

  LocaleController get _locale {
    final LocaleController? cached = _localeCache;
    if (cached != null) return cached;
    final LocaleController created = LocaleController();
    _localeCache = created;
    created.restore();
    return created;
  }"""

MAIN_APP_OLD = """  Widget build(BuildContext context) => MaterialApp.router(
        debugShowCheckedModeBanner: false,"""
MAIN_APP_NEW = """  Widget build(BuildContext context) => LocaleScope(
        controller: _locale,
        child: MaterialApp.router(
          debugShowCheckedModeBanner: false,"""

MAIN_APP_CLOSE_OLD = """        routerDelegate: _router,
        routeInformationParser: const PathInformationParser(),
      );
}"""
MAIN_APP_CLOSE_NEW = """          routerDelegate: _router,
          routeInformationParser: const PathInformationParser(),
        ),
      );
}"""

MAIN_SUBMIT_OLD = """  Future<void> submit() async {
    if (busy || !reply) return;"""
MAIN_SUBMIT_NEW = """  Future<void> submit() async {
    if (busy || !reply) return;
    final SiteStrings s = LocaleScope.stringsOf(context);"""

MAIN_STATUS_OLD = """        422 => 'Check your email and enter at least 10 characters in your brief.',
        429 => 'Request limit reached. Please wait before retrying.',
        _ => 'Receipt unconfirmed. Retry without changing your details.',"""
MAIN_STATUS_NEW = """        422 => s.enquiry('err422',
            'Check your email and enter at least 10 characters in your brief.'),
        429 => s.enquiry(
            'err429', 'Request limit reached. Please wait before retrying.'),
        _ => s.enquiry('errUnconfirmed',
            'Receipt unconfirmed. Retry without changing your details.'),"""

MAIN_NETWORK_ERR_OLD = (
    "      status = 'Connection interrupted. Retry without changing your details.';"
)
MAIN_NETWORK_ERR_NEW = (
    "      status = s.enquiry('errNetwork',"
    " 'Connection interrupted. Retry without changing your details.');"
)

MAIN_RECEIPT_OLD = """          messenger.showSnackBar(SnackBar(
              content: Text('Enquiry recorded. Reference ${body["receipt"]}')));"""
MAIN_RECEIPT_NEW = """          messenger.showSnackBar(SnackBar(
              content: Text(s
                  .enquiry('success', 'Enquiry recorded. Reference {receipt}')
                  .replaceAll('{receipt}', '${body["receipt"]}'))));"""

MAIN_LOCAL_ONLY_OLD = (
    "          const Text('Local testing only. Use fictional details. No email is sent.'),"
)
MAIN_LOCAL_ONLY_NEW = (
    "          Text(LocaleScope.stringsOf(context).enquiry('localOnly',"
    " 'Local testing only. Use fictional details. No email is sent.')),"
)

MAIN_EMAIL_OLD = "              decoration: const InputDecoration(labelText: 'Email')),"
MAIN_EMAIL_NEW = (
    "              decoration: InputDecoration("
    "labelText: LocaleScope.stringsOf(context).enquiry('emailLabel', 'Email'))),"
)

MAIN_BRIEF_OLD = """              decoration: const InputDecoration(
                  labelText: 'What would you like to build?')),"""
MAIN_BRIEF_NEW = """              decoration: InputDecoration(
                  labelText: LocaleScope.stringsOf(context).enquiry(
                      'briefLabel', 'What would you like to build?'))),"""

MAIN_CONSENT_OLD = "              title: const Text('You may reply about this enquiry only.')),"
MAIN_CONSENT_NEW = (
    "              title: Text(LocaleScope.stringsOf(context).enquiry('consent',"
    " 'You may reply about this enquiry only.'))),"
)

MAIN_CANCEL_OLD = "              child: const Text('Cancel')),"
MAIN_CANCEL_NEW = (
    "              child: Text(LocaleScope.stringsOf(context)"
    ".action('cancel', 'Cancel'))),"
)

MAIN_RECORD_OLD = "              child: Text(busy ? 'Recording…' : 'Record enquiry')),"
MAIN_RECORD_NEW = (
    "              child: Text(busy"
    " ? LocaleScope.stringsOf(context).action('recording', 'Recording…')"
    " : LocaleScope.stringsOf(context).action('record', 'Record enquiry'))),"
)

# ------------------------------------------------------------------- screens

SCREENS_IMPORTS_OLD = "import 'content.dart';"
SCREENS_IMPORTS_NEW = """import 'content.dart';
import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';"""

SCREENS_PRODUCTS_OLD = "          label: const Text('All products'),"
SCREENS_PRODUCTS_NEW = (
    "          label: Text(LocaleScope.stringsOf(context)"
    ".action('allProducts', 'All products')),"
)

SCREENS_SERVICES_OLD = "          label: const Text('All services'),"
SCREENS_SERVICES_NEW = (
    "          label: Text(LocaleScope.stringsOf(context)"
    ".action('allServices', 'All services')),"
)

SCREENS_NOTFOUND_OLD = "        const Eyebrow('Not found'),"
SCREENS_NOTFOUND_NEW = (
    "        Eyebrow(LocaleScope.stringsOf(context).heading('notFound', 'Not found')),"
)

SCREENS_NOTFOUND_TITLE_OLD = "          'That page is not here',"
SCREENS_NOTFOUND_TITLE_NEW = (
    "          LocaleScope.stringsOf(context)"
    ".heading('notFoundTitle', 'That page is not here'),"
)

# --------------------------------------------------------------------- tests

PARITY_OLD = """    testWidgets('the language sheet offers English only', (tester) async {
      await tester.pumpWidget(const MaterialApp(
        home: Scaffold(body: SiteLanguageSheet()),
      ));
      expect(find.byKey(const ValueKey<String>('language-en')), findsOneWidget);
      expect(find.text('English'), findsOneWidget);
    });"""
PARITY_NEW = """    testWidgets('the language sheet offers every published language',
        (tester) async {
      await tester.pumpWidget(const MaterialApp(
        home: Scaffold(body: SiteLanguageSheet()),
      ));
      // The picker reads the same registry the lookup layer uses, so it can
      // never offer a language the site cannot render.
      expect(find.byKey(const ValueKey<String>('language-en')), findsOneWidget);
      expect(find.byKey(const ValueKey<String>('language-es')), findsOneWidget);
      expect(find.text('English'), findsOneWidget);
      expect(find.text('Español'), findsOneWidget);
      expect(find.text('Spanish'), findsOneWidget);
    });"""

EDITS = {
    "lib/i18n/es_strings.dart": [
        (ES_ACTIONS_ANCHOR, ES_ACTIONS_ANCHOR + "\n  'close': 'Cerrar',"),
        (ES_A11Y_ANCHOR,
         "  'requiredField': 'campo obligatorio',\n"
         "  'languageNotSaved': 'Idioma cambiado solo para esta visita.',\n};"),
        (ES_TAIL_ANCHOR, ES_HERO),
    ],
    "lib/i18n/strings.dart": [(STRINGS_A11Y, STRINGS_HERO)],
    "lib/hero.dart": [
        (HERO_IMPORTS_OLD, HERO_IMPORTS_NEW),
        (HERO_COPY_OLD, HERO_COPY_NEW),
        (HERO_ATTENTION_OLD, HERO_ATTENTION_NEW),
        (HERO_HEADLINE_OLD, HERO_HEADLINE_NEW),
        (HERO_ITALIC_OLD, HERO_ITALIC_NEW),
        (HERO_SUPPORTING_OLD, HERO_SUPPORTING_NEW),
        (HERO_CLOSING_OLD, HERO_CLOSING_NEW),
        (HERO_PRIMARY_OLD, HERO_PRIMARY_NEW),
        (HERO_SECONDARY_OLD, HERO_SECONDARY_NEW),
        (HERO_NETWORK_OLD, HERO_NETWORK_NEW),
        (HERO_STAGE_OLD, HERO_STAGE_NEW),
        (HERO_TAGLINE_OLD, HERO_TAGLINE_NEW),
    ],
    "lib/router.dart": [
        (ROUTER_IMPORTS_OLD, ROUTER_IMPORTS_NEW),
        (ROUTER_NAVROW_OLD, ROUTER_NAVROW_NEW),
        (ROUTER_NAVLABEL_OLD, ROUTER_NAVLABEL_NEW),
        (ROUTER_MENULABEL_OLD, ROUTER_MENULABEL_NEW),
        (ROUTER_THEME_OLD, ROUTER_THEME_NEW),
        (ROUTER_TOOLTIP_OLD, ROUTER_TOOLTIP_NEW),
        (ROUTER_BUTTON_OLD, ROUTER_BUTTON_NEW),
        (ROUTER_SHEET_OLD, ROUTER_SHEET_NEW),
    ],
    "lib/main.dart": [
        (MAIN_IMPORTS_OLD, MAIN_IMPORTS_NEW),
        (MAIN_STATE_OLD, MAIN_STATE_NEW),
        (MAIN_APP_OLD, MAIN_APP_NEW),
        (MAIN_APP_CLOSE_OLD, MAIN_APP_CLOSE_NEW),
        (MAIN_SUBMIT_OLD, MAIN_SUBMIT_NEW),
        (MAIN_STATUS_OLD, MAIN_STATUS_NEW),
        (MAIN_NETWORK_ERR_OLD, MAIN_NETWORK_ERR_NEW),
        (MAIN_RECEIPT_OLD, MAIN_RECEIPT_NEW),
        (MAIN_LOCAL_ONLY_OLD, MAIN_LOCAL_ONLY_NEW),
        (MAIN_EMAIL_OLD, MAIN_EMAIL_NEW),
        (MAIN_BRIEF_OLD, MAIN_BRIEF_NEW),
        (MAIN_CONSENT_OLD, MAIN_CONSENT_NEW),
        (MAIN_CANCEL_OLD, MAIN_CANCEL_NEW),
        (MAIN_RECORD_OLD, MAIN_RECORD_NEW),
    ],
    "lib/screens.dart": [
        (SCREENS_IMPORTS_OLD, SCREENS_IMPORTS_NEW),
        (SCREENS_PRODUCTS_OLD, SCREENS_PRODUCTS_NEW),
        (SCREENS_SERVICES_OLD, SCREENS_SERVICES_NEW),
        (SCREENS_NOTFOUND_OLD, SCREENS_NOTFOUND_NEW),
        (SCREENS_NOTFOUND_TITLE_OLD, SCREENS_NOTFOUND_TITLE_NEW),
    ],
    "test/parity_test.dart": [(PARITY_OLD, PARITY_NEW)],
}


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def preflight() -> list[str]:
    """Check the members this script calls actually exist."""
    problems: list[str] = []
    path = APP / "lib/i18n/strings.dart"
    if not path.exists():
        return ["lib/i18n/strings.dart: missing"]
    text = path.read_text(encoding="utf-8")
    for member in REQUIRED_STRINGS_MEMBERS:
        # `hero` and `stage` are added by this script, so they are expected to
        # be absent on a first run and present on a re-run.
        if member in ("String hero(", "String stage("):
            continue
        if member not in text:
            problems.append(
                f"lib/i18n/strings.dart: SiteStrings has no `{member.strip()}` "
                f"member. Add it before running this script."
            )
    return problems


def main(argv: list[str]) -> int:
    verify_only = "--verify" in argv
    record = "--record" in argv

    problems = preflight()
    if problems:
        for line in problems:
            print(f"ERROR {line}", file=sys.stderr)
        return 1

    changed: list[str] = []

    for rel, edits in EDITS.items():
        path = APP / rel
        if not path.exists():
            problems.append(f"{rel}: missing")
            continue

        text = path.read_text(encoding="utf-8")
        applied = 0
        skipped = 0

        for old, new in edits:
            if old not in text:
                if new in text:
                    skipped += 1
                    continue
                problems.append(
                    f"{rel}: anchor not found (already changed, or the file "
                    f"moved): {old.splitlines()[0][:70]!r}"
                )
                continue
            if text.count(old) != 1:
                problems.append(
                    f"{rel}: anchor occurs {text.count(old)} times, expected 1: "
                    f"{old.splitlines()[0][:70]!r}"
                )
                continue
            text = text.replace(old, new, 1)
            applied += 1

        if applied == 0 and skipped == len(edits):
            continue

        if applied:
            changed.append(f"{rel}: {applied} edit(s), {skipped} already applied")
            if not verify_only:
                path.write_text(text, encoding="utf-8")

    for line in changed:
        print(line)
    for line in problems:
        print(f"ERROR {line}", file=sys.stderr)

    if problems:
        return 1
    if not changed:
        print("nothing to do — already applied")
    elif verify_only:
        print("verify only: no files written")

    if record and not verify_only:
        print("\n# Pin these after reviewing the diff:")
        for rel in EDITS:
            path = APP / rel
            if path.exists():
                print(f'    "{rel}": "{sha256(path.read_text(encoding="utf-8"))}",')

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
