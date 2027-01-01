import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../lib/content.dart';
import '../lib/screens.dart';
import '../lib/topic_pages.dart' show topicTitles;

/// Wrap a screen the way the shell does, so Material widgets resolve.
Widget _host(Widget child) => MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: child)),
    );

Future<void> _pumpRoute(WidgetTester tester, String path) async {
  await tester.binding.setSurfaceSize(const Size(390, 900));
  await tester.pumpWidget(
    _host(screenFor(path, (_) {}, (String slug, String name) async {})),
  );
  await tester.pumpAndSettle();
}

void main() {
  group('normalisePath', () {
    test('reduces a URL to a route', () {
      expect(normalisePath(''), '/');
      expect(normalisePath('/'), '/');
      expect(normalisePath('products'), '/products');
      expect(normalisePath('/products/'), '/products');
      expect(normalisePath('/products?utm=1'), '/products');
      expect(normalisePath('/products#top'), '/products');
      expect(normalisePath('  /about  '), '/about');
    });
  });

  group('content', () {
    test('publishes exactly nine products with unique slugs', () {
      expect(products.length, 9);
      expect(products.map((Product p) => p.slug).toSet().length, 9);
      for (final Product p in products) {
        expect(productBySlug(p.slug), same(p));
        expect(p.path, '/products/${p.slug}');
      }
    });

    test('no product is described as available, priced or released', () {
      for (final Product p in products) {
        expect(p.stage, anyOf('in_development', 'planned'));
        expect(p.stageLabel, anyOf('In development', 'Planned'));
      }
    });

    test('every navigation target is a published route', () {
      for (final NavItem item in <NavItem>[...navRoutes, ...footerRoutes]) {
        expect(appRoutes, contains(item.path));
      }
    });

    test('allRoutes covers every product and service page', () {
      for (final Product p in products) {
        expect(allRoutes, contains(p.path));
      }
      for (final Service s in services) {
        expect(allRoutes, contains(s.path));
      }
    });

    test('the public email is the approved address', () {
      expect(publicEmail, 'hello@trillionaitech.com');
    });
  });

  group('routes render', () {
    testWidgets('every static route renders a real page', (tester) async {
      for (final String path in appRoutes) {
        if (path == '/') continue; // the shell renders the home page
        await _pumpRoute(tester, path);
        expect(tester.takeException(), isNull, reason: path);
        expect(find.byType(NotFoundScreen), findsNothing, reason: path);
        final String? title = topicTitles[path];
        if (title != null) {
          expect(find.text(title), findsOneWidget, reason: path);
        }
      }
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('all nine product pages render and name the product',
        (tester) async {
      for (final Product p in products) {
        await _pumpRoute(tester, p.path);
        expect(tester.takeException(), isNull, reason: p.path);
        expect(find.byType(NotFoundScreen), findsNothing, reason: p.path);
        expect(find.text(p.name), findsWidgets, reason: p.path);
      }
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('every service page renders', (tester) async {
      for (final Service s in services) {
        await _pumpRoute(tester, s.path);
        expect(tester.takeException(), isNull, reason: s.path);
        expect(find.byType(NotFoundScreen), findsNothing, reason: s.path);
      }
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('an unknown subpage still shows the not-found screen',
        (tester) async {
      await _pumpRoute(tester, '/roadmap/next');
      expect(find.byType(NotFoundScreen), findsOneWidget);
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('an unknown product slug shows the not-found screen',
        (tester) async {
      await _pumpRoute(tester, '/products/does-not-exist');
      expect(find.text('That page is not here'), findsOneWidget);
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('an unknown service slug shows the not-found screen',
        (tester) async {
      await _pumpRoute(tester, '/services/does-not-exist');
      expect(find.text('That page is not here'), findsOneWidget);
      await tester.binding.setSurfaceSize(null);
    });

    testWidgets('the products page renders at phone, tablet and desktop widths',
        (tester) async {
      for (final double width in <double>[390, 768, 1440]) {
        await tester.binding.setSurfaceSize(Size(width, 900));
        await tester.pumpWidget(
          _host(screenFor('/products', (_) {}, (String s, String n) async {})),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: 'width $width');
      }
      await tester.binding.setSurfaceSize(null);
    });
  });
}
