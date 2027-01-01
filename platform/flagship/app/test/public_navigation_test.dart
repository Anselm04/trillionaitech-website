/// Public navigation regression tests for the flagship website.
///
/// `parity_test.dart` owns the catalogue and the URL parser, and
/// `app_routing_test.dart` owns layout, appearance and one deep link. This
/// suite covers what a visitor does between those:
///
///   * every product page reached by its own shareable address,
///   * browser route updates, and the back button from a deep link,
///   * the mobile menu,
///   * the enquiry callbacks.
///
/// Nothing here performs I/O. The home page is a plain widget rather than the
/// real one, so no catalogue request is made and `pumpAndSettle` has nothing to
/// wait for; the enquiry callback is injected, so a passing test proves the
/// router handed the request to the app rather than opening the network dialog
/// itself.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../lib/content.dart';
import '../lib/router.dart';

/// Records what the router asked the app to do, instead of doing it.
class _Recorder {
  final List<String> calls = <String>[];

  Future<void> enquire(String slug, String name) async {
    calls.add('$slug|$name');
  }

  void toggleTheme() => calls.add('theme');
}

/// A home page with no I/O behind it.
Widget _home(BuildContext context, ValueChanged<String> go) => Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          const Text('HOME'),
          TextButton(
            onPressed: () => go('/products/appforge'),
            child: const Text('OPEN APPFORGE'),
          ),
        ],
      ),
    );

FlagshipRouterDelegate _delegate(_Recorder recorder) =>
    FlagshipRouterDelegate(
      navigatorKey: GlobalKey<NavigatorState>(),
      homeBuilder: _home,
      enquire: recorder.enquire,
      onThemeToggle: recorder.toggleTheme,
    );

Future<void> _pump(WidgetTester tester, FlagshipRouterDelegate delegate) async {
  await tester.pumpWidget(MaterialApp.router(
    routerDelegate: delegate,
    routeInformationParser: const PathInformationParser(),
  ));
  await tester.pumpAndSettle();
}

/// Scroll [finder] into view, then tap it.
///
/// Product and service pages are taller than a phone, so a plain tap would
/// silently miss the button.
Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void main() {
  group('shareable product addresses', () {
    testWidgets('all nine products open from their own address',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 2600));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      // The catalogue itself is checked against catalogue.json in
      // parity_test.dart; this only stops the loop below being vacuous.
      expect(products.length, 9);

      for (final Product product in products) {
        await delegate.setNewRoutePath(product.path);
        await tester.pumpAndSettle();

        expect(delegate.currentPath, product.path, reason: product.slug);
        // The address the browser would show, so a refresh lands here again.
        expect(delegate.currentConfiguration, product.path,
            reason: product.slug);
        expect(find.text(product.name), findsWidgets, reason: product.slug);
        expect(find.text(product.stageLabel), findsWidgets,
            reason: product.slug);
        expect(find.text('Register interest'), findsOneWidget,
            reason: product.slug);
        // Whatever its stage, no product may read as available.
        expect(find.textContaining('not available for purchase'),
            findsOneWidget,
            reason: product.slug);
      }
    });

    testWidgets('an unknown product or service address is not found',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      for (final String path in <String>[
        '/products/not-a-product',
        '/services/not-a-service',
      ]) {
        await delegate.setNewRoutePath(path);
        await tester.pumpAndSettle();

        expect(delegate.currentPath, path);
        expect(find.text('That page is not here'), findsOneWidget,
            reason: path);
        expect(find.text('Register interest'), findsNothing, reason: path);
      }
    });
  });

  group('browser route updates', () {
    testWidgets('each address renders its own page and is written back',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      const Map<String, String> pages = <String, String>{
        '/products': 'Nine products and their availability',
        '/services': 'What you can commission today',
        '/solutions': 'How the ecosystem fits a real business',
        '/industries': 'Any business. Every ambition.',
        '/portfolio': 'Design concepts',
        '/about': 'A small studio, building practical software',
        '/faq': 'Questions, answered honestly',
        '/contact': 'Tell us what slows you down',
        '/privacy': 'Privacy policy',
        '/terms': 'Terms of use',
      };

      for (final MapEntry<String, String> page in pages.entries) {
        await delegate.setNewRoutePath(page.key);
        await tester.pumpAndSettle();

        expect(delegate.currentPath, page.key);
        expect(delegate.currentConfiguration, page.key);
        expect(find.text(page.value), findsWidgets, reason: page.key);
      }
    });

    testWidgets('back from a deep link returns home, then leaves the site',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      await delegate.setNewRoutePath('/products/trillionengine');
      await tester.pumpAndSettle();
      expect(find.text('TrillionEngine'), findsWidgets);

      expect(await delegate.popRoute(), isTrue);
      await tester.pumpAndSettle();
      expect(delegate.currentPath, '/');
      expect(find.text('HOME'), findsOneWidget);

      // At the home page there is nowhere left to go, so the browser is told
      // to handle it rather than the site swallowing the press.
      expect(await delegate.popRoute(), isFalse);
    });
  });

  group('the mobile menu', () {
    testWidgets('lists every navigation and legal route',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      // The nav row is only rendered on a wide header, so on a phone the menu
      // is the only way to reach these pages.
      expect(find.widgetWithText(TextButton, 'Ecosystem'), findsNothing);

      await tester.tap(find.byTooltip('Open menu'));
      await tester.pumpAndSettle();

      for (final NavItem item in <NavItem>[...navRoutes, ...footerRoutes]) {
        expect(find.widgetWithText(ListTile, item.label), findsOneWidget,
            reason: item.label);
      }
    });

    testWidgets('choosing a route navigates and closes the sheet',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      await tester.tap(find.byTooltip('Open menu'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ListTile, 'Products'));
      await tester.pumpAndSettle();

      expect(delegate.currentPath, '/products');
      expect(find.byType(ListTile), findsNothing,
          reason: 'the sheet closed behind the navigation');
      expect(find.text('Nine products and their availability'), findsWidgets);
    });

    testWidgets('a legal route is reachable from the menu',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final FlagshipRouterDelegate delegate = _delegate(_Recorder());
      await _pump(tester, delegate);

      await tester.tap(find.byTooltip('Open menu'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ListTile, 'Privacy'));
      await tester.pumpAndSettle();

      expect(delegate.currentPath, '/privacy');
      expect(find.text('Privacy policy'), findsWidgets);
    });
  });

  group('enquiry callbacks', () {
    testWidgets('Register interest hands the product to the app',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 2600));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final _Recorder recorder = _Recorder();
      final FlagshipRouterDelegate delegate = _delegate(recorder);
      await _pump(tester, delegate);

      final Product product = products.first;
      await delegate.setNewRoutePath(product.path);
      await tester.pumpAndSettle();

      await _tap(tester, find.text('Register interest'));

      expect(recorder.calls, <String>['${product.slug}|${product.name}']);
      expect(delegate.currentPath, product.path);
      expect(tester.takeException(), isNull);
    });

    testWidgets('the contact page asks about "not sure yet"',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 2600));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final _Recorder recorder = _Recorder();
      final FlagshipRouterDelegate delegate = _delegate(recorder);
      await _pump(tester, delegate);

      await delegate.setNewRoutePath('/contact');
      await tester.pumpAndSettle();

      await _tap(tester, find.text('Send an enquiry'));

      expect(recorder.calls, <String>['not-sure|Not sure yet']);
      expect(tester.takeException(), isNull);
    });

    testWidgets('a service page hands its own slug to the app',
        (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(1200, 2600));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final _Recorder recorder = _Recorder();
      final FlagshipRouterDelegate delegate = _delegate(recorder);
      await _pump(tester, delegate);

      final Service service = services.first;
      await delegate.setNewRoutePath(service.path);
      await tester.pumpAndSettle();

      await _tap(tester, find.text('Discuss this service'));

      expect(recorder.calls, <String>['${service.slug}|${service.name}']);
      expect(tester.takeException(), isNull);
    });
  });
}
