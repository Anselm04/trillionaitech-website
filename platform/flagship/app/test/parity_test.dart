import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../lib/content.dart';
import '../lib/router.dart';

/// The canonical catalogue is the single source of truth for what stage each
/// product is at. `content.dart` is what the site actually shows. If the two
/// disagree, the site is telling visitors something the catalogue does not.
Map<String, String> readCatalogue(File file) {
  final dynamic decoded = jsonDecode(file.readAsStringSync());
  final List<dynamic> rows = decoded is Map<String, dynamic>
      ? (decoded['products'] as List<dynamic>)
      : decoded as List<dynamic>;
  final Map<String, String> stages = <String, String>{};
  for (final dynamic row in rows) {
    if (row is Map) {
      stages[row['slug'] as String] = row['stage'] as String;
    } else {
      final List<dynamic> cells = row as List<dynamic>;
      stages[cells[0] as String] = cells[3] as String;
    }
  }
  return stages;
}

void main() {
  group('catalogue parity', () {
    late Map<String, String> canonical;

    setUpAll(() {
      final File file = File('../catalogue.json');
      expect(file.existsSync(), isTrue,
          reason: 'expected the canonical catalogue at ${file.absolute.path}');
      canonical = readCatalogue(file);
    });

    test('the catalogue lists exactly nine products', () {
      expect(canonical.length, 9);
    });

    test('every product in content.dart matches the catalogue stage', () {
      expect(products.length, canonical.length);
      for (final Product p in products) {
        expect(canonical.containsKey(p.slug), isTrue,
            reason: '${p.slug} is not in the catalogue');
        expect(p.stage, canonical[p.slug], reason: p.slug);
      }
    });

    test('the stage label matches the stage', () {
      const Map<String, String> labels = <String, String>{
        'in_development': 'In development',
        'planned': 'Planned',
      };
      for (final Product p in products) {
        expect(p.stageLabel, labels[p.stage], reason: p.slug);
      }
    });

    test('TrillionEngine and Education are planned, the other seven are not',
        () {
      final Set<String> planned = products
          .where((Product p) => p.stage == 'planned')
          .map((Product p) => p.slug)
          .toSet();
      expect(planned, <String>{'trillionengine', 'education'});
      expect(
        products.where((Product p) => p.stage == 'in_development').length,
        7,
      );
    });
  });

  group('URL routing', () {
    const PathInformationParser parser = PathInformationParser();

    test('a path deep link parses', () async {
      expect(
        await parser.parseRouteInformation(
            RouteInformation(uri: Uri.parse('/products/appforge'))),
        '/products/appforge',
      );
    });

    test('a hash deep link parses', () async {
      expect(
        await parser.parseRouteInformation(
            RouteInformation(uri: Uri.parse('/#/products/appforge'))),
        '/products/appforge',
      );
    });

    test('the root parses to the home page', () async {
      expect(
        await parser.parseRouteInformation(RouteInformation(uri: Uri.parse('/'))),
        '/',
      );
    });

    test('a route is written back as a URL', () {
      final RouteInformation? info =
          parser.restoreRouteInformation('/products/appforge');
      expect(info?.uri.path, '/products/appforge');
    });
  });

  group('router delegate', () {
    FlagshipRouterDelegate build() => FlagshipRouterDelegate(
          navigatorKey: GlobalKey<NavigatorState>(),
          homeBuilder: (BuildContext context, ValueChanged<String> go) =>
              const Text('HOME'),
          enquire: (String slug, String name) async {},
          onThemeToggle: () {},
        );

    test('starts on the home page', () {
      expect(build().currentPath, '/');
    });

    test('navigates and normalises the path', () {
      final FlagshipRouterDelegate d = build();
      d.go('products/appforge');
      expect(d.currentPath, '/products/appforge');
      expect(d.currentConfiguration, '/products/appforge');
    });

    test('a browser navigation is adopted', () async {
      final FlagshipRouterDelegate d = build();
      await d.setNewRoutePath('/about');
      expect(d.currentPath, '/about');
    });

    test('back returns to the home page, then leaves the site', () async {
      final FlagshipRouterDelegate d = build();
      d.go('/about');
      expect(await d.popRoute(), isTrue);
      expect(d.currentPath, '/');
      expect(await d.popRoute(), isFalse);
    });
  });

  group('shell', () {
    testWidgets('a hero tile opens the product page it names', (tester) async {
      final FlagshipRouterDelegate delegate = FlagshipRouterDelegate(
        navigatorKey: GlobalKey<NavigatorState>(),
        homeBuilder: (BuildContext context, ValueChanged<String> go) => Center(
          child: TextButton(
            onPressed: () => go('/products/appforge'),
            child: const Text('OPEN'),
          ),
        ),
        enquire: (String slug, String name) async {},
        onThemeToggle: () {},
      );

      await tester.binding.setSurfaceSize(const Size(390, 900));
      await tester.pumpWidget(MaterialApp.router(
        routerDelegate: delegate,
        routeInformationParser: const PathInformationParser(),
      ));
      await tester.pumpAndSettle();

      await tester.tap(find.text('OPEN'));
      await tester.pumpAndSettle();

      expect(delegate.currentPath, '/products/appforge');
      expect(find.text('AppForge'), findsWidgets);
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('the theme and language controls are on every route',
        (tester) async {
      final FlagshipRouterDelegate delegate = FlagshipRouterDelegate(
        navigatorKey: GlobalKey<NavigatorState>(),
        homeBuilder: (BuildContext context, ValueChanged<String> go) =>
            const Text('HOME'),
        enquire: (String slug, String name) async {},
        onThemeToggle: () {},
      );

      await tester.binding.setSurfaceSize(const Size(1440, 900));
      await tester.pumpWidget(MaterialApp.router(
        routerDelegate: delegate,
        routeInformationParser: const PathInformationParser(),
      ));
      await tester.pumpAndSettle();

      for (final String path in <String>['/about', '/products', '/contact']) {
        delegate.go(path);
        await tester.pumpAndSettle();
        expect(find.byIcon(Icons.dark_mode_outlined), findsOneWidget,
            reason: path);
        expect(find.byTooltip('Language: English'), findsOneWidget,
            reason: path);
      }
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('the language sheet offers every published language',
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
    });
  });
}
