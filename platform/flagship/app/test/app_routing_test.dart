import 'package:flutter/material.dart';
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

/// The search, appearance, language and menu controls, wherever the header puts them.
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

    testWidgets('keeps 44px targets for search, appearance, language and menu',
        (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 900));
      await _boot(tester, _app(_delegate()));
      final Finder buttons = _headerButtons();
      expect(buttons, findsNWidgets(4));
      for (int i = 0; i < 4; i++) {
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
      expect(tester.widget<SiteShell>(find.byType(SiteShell)).current, '/products/appforge');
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
      await tester.pumpAndSettle();
      expect(find.byIcon(Icons.dark_mode_outlined), findsOneWidget);
      await tester.tap(find.descendant(of: find.byType(SiteHeader), matching: find.text('About')));
      await tester.pump();
      expect(find.byIcon(Icons.dark_mode_outlined), findsOneWidget);
      await tester.binding.setSurfaceSize(null);
    });
  });
}
