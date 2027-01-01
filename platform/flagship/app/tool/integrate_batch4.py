#!/usr/bin/env python3
"""Batch 4: connect the flagship app to the router, and align product stages.

`lib/main.dart`, `lib/content.dart` and `lib/router.dart` are large files, and
hand-written unified diffs for them have failed to apply twice. This applies
the same edits as exact substring replacements instead:

  * it refuses to run unless the input files are the exact blobs the edits were
    authored against (blob SHA guard);
  * it refuses to run unless every anchor appears exactly once;
  * it writes nothing until every edit in every file has been checked.

Nothing outside the listed anchors is touched.

Usage, from the repository root:

    python3 platform/flagship/app/tool/integrate_batch4.py --check
    python3 platform/flagship/app/tool/integrate_batch4.py
"""

from __future__ import annotations

import hashlib
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[4]
APP = ROOT / "platform" / "flagship" / "app"

MAIN = APP / "lib" / "main.dart"
CONTENT = APP / "lib" / "content.dart"
ROUTER = APP / "lib" / "router.dart"
TEST = APP / "test" / "app_routing_test.dart"

# The blobs these edits were authored against. If a file has moved on, stop:
# the anchors below may no longer mean what they meant.
EXPECTED = {
    MAIN: "a34ae129cc28976afca078777818f379258b8a75",
    CONTENT: "ef3ec0765146d4042390db6523ca9e13f8628197",
    ROUTER: "9f07a850a9f16d929c12698684f78f93ba7b3156",
}


def blob_sha(path: pathlib.Path) -> str:
    data = path.read_bytes()
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


# --------------------------------------------------------------- main.dart

MAIN_EDITS = [
    (
        "router import",
        """import 'hero.dart';
import 'screens.dart';
""",
        """import 'hero.dart';
import 'router.dart';
import 'screens.dart';
""",
    ),
    (
        "app state owns the router",
        """class _FlagshipAppState extends State<FlagshipApp> {
  bool dark = true;
  final GlobalKey<NavigatorState> _navigator = GlobalKey<NavigatorState>();
""",
        """class _FlagshipAppState extends State<FlagshipApp> {
  bool dark = true;
  final GlobalKey<NavigatorState> _navigator = GlobalKey<NavigatorState>();

  /// Owns the current route and keeps the browser URL in step, so a deep link,
  /// a refresh and the back button all land on the same page.
  ///
  /// The delegate builds the Navigator with [_navigator], which is the key
  /// [_enquire] uses to reach the overlay.
  late final FlagshipRouterDelegate _router = FlagshipRouterDelegate(
    navigatorKey: _navigator,
    homeBuilder: (BuildContext context, ValueChanged<String> go) =>
        Flagship(go: go, onThemeToggle: _toggleTheme),
    enquire: _enquire,
    onThemeToggle: _toggleTheme,
  );

  /// The appearance lives above the router, so it survives navigation.
  void _toggleTheme() => setState(() => dark = !dark);

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }
""",
    ),
    (
        "build uses the router",
        """  Widget build(BuildContext context) => MaterialApp(
        debugShowCheckedModeBanner: false,
        navigatorKey: _navigator,
        theme: ThemeData.light().copyWith(
            colorScheme: const ColorScheme.light(primary: Color(0xff72500f)),
            scaffoldBackgroundColor: const Color(0xfff7f4ed)),
        darkTheme: ThemeData.dark().copyWith(
            colorScheme: const ColorScheme.dark(primary: Color(0xffedbc57)),
            scaffoldBackgroundColor: const Color(0xff061121)),
        themeMode: dark ? ThemeMode.dark : ThemeMode.light,
        home: FlagshipShell(
          enquire: _enquire,
          homeBuilder: (BuildContext context) =>
              Flagship(onThemeToggle: () => setState(() => dark = !dark)),
        ),
      );
""",
        """  Widget build(BuildContext context) => MaterialApp.router(
        debugShowCheckedModeBanner: false,
        theme: ThemeData.light().copyWith(
            colorScheme: const ColorScheme.light(primary: Color(0xff72500f)),
            scaffoldBackgroundColor: const Color(0xfff7f4ed)),
        darkTheme: ThemeData.dark().copyWith(
            colorScheme: const ColorScheme.dark(primary: Color(0xffedbc57)),
            scaffoldBackgroundColor: const Color(0xff061121)),
        themeMode: dark ? ThemeMode.dark : ThemeMode.light,
        routerDelegate: _router,
        routeInformationParser: const PathInformationParser(),
      );
""",
    ),
    (
        "Flagship takes a route callback",
        """class Flagship extends StatefulWidget {
  final VoidCallback? onThemeToggle;
  const Flagship({super.key, this.onThemeToggle});
""",
        """/// Navigation used when [Flagship] is built without a router.
///
/// The widget tests build it directly, so `go` stays optional and defaults to
/// doing nothing rather than breaking those call sites.
void _noopGo(String path) {}

class Flagship extends StatefulWidget {
  final VoidCallback? onThemeToggle;

  /// Navigate to a route. A hero tile opens the product page it names.
  final ValueChanged<String> go;

  const Flagship({super.key, this.onThemeToggle, this.go = _noopGo});
""",
    ),
    (
        "hero tiles route to product pages",
        """                HeroPanel(
                    onExplore: explore,
                    onProduct: explore,
                    onBuild: buildBusiness),
""",
        """                HeroPanel(
                    onExplore: explore,
                    onProduct: (String slug) => widget.go('/products/$slug'),
                    onBuild: buildBusiness),
""",
    ),
    (
        "home doc names the live shell",
        """  /// [FlagshipShell], so this returns content only""",
        """  /// [SiteShell], so this returns content only""",
    ),
]

# ------------------------------------------------------------ content.dart

CONTENT_EDITS = [
    (
        "TrillionEngine is planned",
        """      'Publishing preparation',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
""",
        """      'Publishing preparation',
    ],
    stage: 'planned',
    stageLabel: 'Planned',
""",
    ),
    (
        "Education is planned",
        """      'Team training',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
""",
        """      'Team training',
    ],
    stage: 'planned',
    stageLabel: 'Planned',
""",
    ),
]

# ------------------------------------------------------------- router.dart

ROUTER_EDITS = [
    (
        "header row cannot overflow",
        """            final bool wide = box.maxWidth >= 900;
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: box.maxWidth >= 1200 ? 32 : 16,
                    vertical: 8,
                  ),
                  child: Row(
                    children: <Widget>[
                      SiteBrand(go: go),
                      const Spacer(),
                      if (wide) ...<Widget>[
                        Flexible(child: _NavRow(current: current, go: go)),
                        const SizedBox(width: 8),
                      ],
                      SiteThemeButton(onPressed: onThemeToggle),
                      SiteLanguageButton(),
                      if (!wide) ...<Widget>[
                        const SizedBox(width: 4),
                        _MenuButton(current: current, go: go),
                      ],
                    ],
                  ),
                ),
""",
        """            final bool wide = box.maxWidth >= 900;
            // The full wordmark needs room. Below that the short form keeps the
            // brand legible without pushing the controls off a phone screen.
            final bool fullWordmark = box.maxWidth >= 620;
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: box.maxWidth >= 1200 ? 32 : 16,
                    vertical: 8,
                  ),
                  child: Row(
                    children: <Widget>[
                      if (wide) ...<Widget>[
                        SiteBrand(go: go),
                        const Spacer(),
                        Flexible(child: _NavRow(current: current, go: go)),
                        const SizedBox(width: 8),
                      ] else
                        // On a phone the brand is the only thing that can give
                        // way, so it flexes and ellipsises while the controls
                        // keep their 44px targets.
                        Flexible(
                          child: SiteBrand(
                            go: go,
                            wordmark: fullWordmark
                                ? 'TRILLIONAI TECH / NEW ZEALAND'
                                : 'TRILLIONAI TECH',
                          ),
                        ),
                      SiteThemeButton(onPressed: onThemeToggle),
                      SiteLanguageButton(),
                      if (!wide) _MenuButton(current: current, go: go),
                    ],
                  ),
                ),
""",
    ),
    (
        "brand takes a wordmark",
        """class SiteBrand extends StatelessWidget {
  const SiteBrand({super.key, required this.go});

  final ValueChanged<String> go;
""",
        """class SiteBrand extends StatelessWidget {
  const SiteBrand({
    super.key,
    required this.go,
    this.wordmark = 'TRILLIONAI TECH / NEW ZEALAND',
  });

  final ValueChanged<String> go;

  /// The wordmark text. Shortened on narrow screens so the header never
  /// overflows; the monogram still carries the brand.
  final String wordmark;
""",
    ),
    (
        "brand text is the wordmark",
        """                Flexible(
                  child: Text(
                    'TRILLIONAI TECH / NEW ZEALAND',
                    overflow: TextOverflow.ellipsis,
""",
        """                Flexible(
                  child: Text(
                    wordmark,
                    overflow: TextOverflow.ellipsis,
                    maxLines: 1,
""",
    ),
    (
        "theme button keeps a 44px target",
        """    return IconButton(
      onPressed: onPressed,
      tooltip:
          dark ? 'Switch to light appearance' : 'Switch to dark appearance',
""",
        """    return IconButton(
      onPressed: onPressed,
      constraints: const BoxConstraints.tightFor(width: 44, height: 44),
      padding: EdgeInsets.zero,
      tooltip:
          dark ? 'Switch to light appearance' : 'Switch to dark appearance',
""",
    ),
    (
        "language button keeps a 44px target",
        """  Widget build(BuildContext context) => IconButton(
        tooltip: 'Language: English',
        onPressed: () => showModalBottomSheet<void>(
""",
        """  Widget build(BuildContext context) => IconButton(
        tooltip: 'Language: English',
        constraints: const BoxConstraints.tightFor(width: 44, height: 44),
        padding: EdgeInsets.zero,
        onPressed: () => showModalBottomSheet<void>(
""",
    ),
    (
        "menu button keeps a 44px target",
        """  Widget build(BuildContext context) => IconButton(
        tooltip: 'Open menu',
        onPressed: () => showModalBottomSheet<void>(
""",
        """  Widget build(BuildContext context) => IconButton(
        tooltip: 'Open menu',
        constraints: const BoxConstraints.tightFor(width: 44, height: 44),
        padding: EdgeInsets.zero,
        onPressed: () => showModalBottomSheet<void>(
""",
    ),
]

EDITS = {
    MAIN: MAIN_EDITS,
    CONTENT: CONTENT_EDITS,
    ROUTER: ROUTER_EDITS,
}

# ------------------------------------------------------- new test file

TEST_SOURCE = """import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/main.dart';
import 'package:trillionai_flagship/router.dart';

/// App-level routing.
///
/// The other suites pump pieces in isolation. These pump the real app and the
/// real shell, so a header that overflows on a phone, a route that renders
/// nothing, or an appearance that resets on navigation fails here.
///
/// The catalogue is fetched over HTTP. `flutter_test` answers every request
/// with a 400, so the enquiry gate stays closed and nothing leaves the test.
Widget _app(FlagshipRouterDelegate delegate) => MaterialApp.router(
      routerDelegate: delegate,
      routeInformationParser: const PathInformationParser(),
    );

FlagshipRouterDelegate _delegate() => FlagshipRouterDelegate(
      navigatorKey: GlobalKey<NavigatorState>(),
      homeBuilder: (BuildContext context, ValueChanged<String> go) =>
          Flagship(go: go),
      enquire: (String slug, String name) async {},
      onThemeToggle: () {},
    );

/// Pump the app and let the catalogue request settle, so no timer is left
/// pending when the test ends.
Future<void> _boot(WidgetTester tester, Widget app) async {
  await tester.pumpWidget(app);
  await tester.pump(const Duration(milliseconds: 100));
}

/// The appearance, language and menu controls, wherever the header puts them.
Finder _headerButtons() => find.descendant(
      of: find.byType(SiteHeader),
      matching: find.byType(IconButton),
    );

void main() {
  group('the shell header', () {
    testWidgets('fits phone, tablet and desktop without overflowing',
        (tester) async {
      for (final double width in <double>[360, 390, 768, 1024, 1440]) {
        await tester.binding.setSurfaceSize(Size(width, 900));
        await _boot(tester, _app(_delegate()));
        expect(tester.takeException(), isNull, reason: 'width $width');
        expect(find.byTooltip('Language: English'), findsOneWidget,
            reason: 'width $width');
      }
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('keeps 44px targets for appearance, language and menu',
        (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 900));
      await _boot(tester, _app(_delegate()));
      final Finder buttons = _headerButtons();
      expect(buttons, findsNWidgets(3));
      for (int i = 0; i < 3; i++) {
        final Size size = tester.getSize(buttons.at(i));
        expect(size.width, greaterThanOrEqualTo(44.0), reason: 'button $i');
        expect(size.height, greaterThanOrEqualTo(44.0), reason: 'button $i');
      }
      await tester.binding.setSurfaceSize(null);
    });
  });

  group('routing', () {
    testWidgets('a deep link renders the named product', (tester) async {
      final FlagshipRouterDelegate delegate = _delegate();
      await tester.binding.setSurfaceSize(const Size(1440, 900));
      await _boot(tester, _app(delegate));
      delegate.go('/products/testlab');
      await tester.pump();
      expect(delegate.currentPath, '/products/testlab');
      expect(find.text('TrillionAI TestLab'), findsWidgets);
      expect(tester.takeException(), isNull);
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('back returns to the home page', (tester) async {
      final FlagshipRouterDelegate delegate = _delegate();
      await tester.binding.setSurfaceSize(const Size(1440, 900));
      await _boot(tester, _app(delegate));
      delegate.go('/about');
      await tester.pump();
      expect(await delegate.popRoute(), isTrue);
      await tester.pump();
      expect(delegate.currentPath, '/');
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('an unknown route shows the not-found page', (tester) async {
      final FlagshipRouterDelegate delegate = _delegate();
      await tester.binding.setSurfaceSize(const Size(1440, 900));
      await _boot(tester, _app(delegate));
      delegate.go('/no-such-page');
      await tester.pump();
      expect(find.text('That page is not here'), findsOneWidget);
      await tester.binding.setSurfaceSize(null);
    });
  });

  group('the real app', () {
    testWidgets('boots at phone, tablet and desktop widths', (tester) async {
      for (final double width in <double>[390, 768, 1440]) {
        await tester.binding.setSurfaceSize(Size(width, 900));
        await _boot(tester, const FlagshipApp());
        expect(tester.takeException(), isNull, reason: 'width $width');
        expect(find.byTooltip('Language: English'), findsOneWidget,
            reason: 'width $width');
      }
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('a hero tile opens the product page it names', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 900));
      await _boot(tester, const FlagshipApp());
      final Finder tile =
          find.byKey(const ValueKey<String>('hero-tile-appforge'));
      await tester.ensureVisible(tile);
      await tester.pump();
      await tester.tap(tile);
      await tester.pump();
      expect(find.text('AppForge'), findsWidgets);
      expect(tester.takeException(), isNull);
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('the appearance survives navigation', (tester) async {
      await tester.binding.setSurfaceSize(const Size(1440, 900));
      await _boot(tester, const FlagshipApp());
      // The app opens dark, so the control offers the light appearance.
      expect(find.byIcon(Icons.light_mode_outlined), findsOneWidget);
      await tester.tap(find.byIcon(Icons.light_mode_outlined));
      await tester.pump();
      expect(find.byIcon(Icons.dark_mode_outlined), findsOneWidget);
      await tester.tap(find.text('About').first);
      await tester.pump();
      expect(find.byIcon(Icons.dark_mode_outlined), findsOneWidget);
      await tester.binding.setSurfaceSize(null);
    });
  });
}
"""


def main(argv: list[str]) -> int:
    check = "--check" in argv

    for path, sha in EXPECTED.items():
        actual = blob_sha(path)
        if actual != sha:
            raise SystemExit(
                "%s: expected blob %s, found %s. The file has moved on; "
                "re-author the edits against the new content."
                % (path.relative_to(ROOT), sha, actual)
            )

    rewritten: dict[pathlib.Path, str] = {}
    for path, edits in EDITS.items():
        text = path.read_text()
        for label, old, new in edits:
            found = text.count(old)
            if found != 1:
                raise SystemExit(
                    "%s: anchor %r matches %d times, expected exactly 1"
                    % (path.relative_to(ROOT), label, found)
                )
            text = text.replace(old, new, 1)
        rewritten[path] = text

    for path, text in rewritten.items():
        if not check:
            path.write_text(text)
        print("%s %s" % ("checked" if check else "wrote", path.relative_to(ROOT)))

    if not check:
        TEST.write_text(TEST_SOURCE)
        print("wrote %s" % TEST.relative_to(ROOT))

    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
