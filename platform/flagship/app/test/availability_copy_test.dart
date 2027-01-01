import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/hero.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/i18n/strings.dart';
import 'package:trillionai_flagship/site_search.dart';

String _stage(Product product, bool spanish) {
  if (!spanish) return product.stageLabel;
  return product.stage == 'planned' ? 'Planificado' : 'En desarrollo';
}

void main() {
  for (final language in ['en', 'es']) {
    final es = language == 'es';
    final strings = SiteStrings(language);

    test('home metadata describes the closed preview in $language', () {
      final description = pageMetadata('/', strings).description;
      expect(description, contains(es ? 'Vista previa' : 'Preview'));
      expect(description, contains(es
          ? 'Siete productos están en desarrollo y dos están planificados.'
          : 'Seven products are in development and two are planned.'));
      expect(description, contains(es ? 'No se admiten compras.' : 'Purchases are closed.'));
      if (!es) {
        final html = File('web/index.html').readAsStringSync();
        expect(html, contains('name="description" content="$description"'));
      }
    });

    testWidgets('mobile hero distinguishes the vision from today’s preview in $language',
        (tester) async {
      await tester.binding.setSurfaceSize(const Size(320, 800));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final locale = LocaleController(initialCode: language);
      addTearDown(locale.dispose);
      await tester.pumpWidget(LocaleScope(
        controller: locale,
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: HeroPanel(onBuild: () {}, onExplore: () {}, onProduct: (_) {}),
            ),
          ),
        ),
      ));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);

      final vision = find.text(es ? 'Nuestra visión de futuro' : 'Our vision for the future');
      final slogan = find.textContaining(es
          ? 'Nuestra IA lo construye, lo gestiona y lo hace crecer.'
          : 'Our AI builds it, runs it and grows it.');
      final notice = find.textContaining(es
          ? 'Puede planificar en su dispositivo o consultar a nuestra IA sobre su proyecto. No se genera software automáticamente.'
          : 'You can plan on this device or ask our AI about your project. No automatic build starts here.');
      final action = find.text(es ? 'Construir mi negocio' : 'Build My Business');
      expect(tester.getBottomLeft(vision).dy, lessThan(tester.getTopLeft(slogan).dy));
      expect(tester.getBottomLeft(notice).dy, lessThan(tester.getTopLeft(action).dy));
      for (final product in products) {
        final tile = find.byKey(ValueKey('hero-tile-${product.slug}'));
        expect(find.descendant(of: tile, matching: find.text(_stage(product, es))),
            findsOneWidget, reason: product.slug);
      }
    });

    testWidgets('search and page descriptions show the same stage once in $language',
        (tester) async {
      final locale = LocaleController(initialCode: language);
      addTearDown(locale.dispose);
      await tester.pumpWidget(LocaleScope(
        controller: locale,
        child: MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => showSiteSearch(context, (_) {}),
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      ));
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      for (final product in products) {
        final tagline = strings.product(product.slug)?.tagline ?? product.tagline;
        final description = '${_stage(product, es)}. $tagline';
        expect(pageMetadata(product.path, strings).description, description);
        final result = find.byKey(ValueKey('search-result-${product.path}'));
        final kind = es ? 'Producto' : 'Product';
        expect(find.descendant(of: result, matching: find.text('$kind · $description')),
            findsOneWidget, reason: product.slug);
      }
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  }
}
