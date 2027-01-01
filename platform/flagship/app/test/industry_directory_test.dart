// Tests for the industry directory.
//
// Two things are being protected here. First the data repair: the English page
// lists 20 industries and the Spanish list only carried 19, so a Spanish
// visitor silently lost "Local services". `industryEntriesFor` is the single
// place that repairs it, and the tests below fail if either list drifts again.
// Second the search: it is the only way to reach an industry quickly on a
// phone, so it must match accents, both languages, and an empty result.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/i18n/strings.dart';
import 'package:trillionai_flagship/industry_directory.dart';

/// Pumps the directory on a phone-sized surface.
///
/// No [LocaleScope] is installed, which is the case the widget must survive:
/// `LocaleScope.of` falls back to a detached English controller.
Future<void> _pump(WidgetTester tester, Widget child) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);

  await tester.pumpWidget(
    MaterialApp(
      theme: ThemeData(useMaterial3: true),
      home: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  );
  await tester.pumpAndSettle();
}

/// Pumps the directory with a Spanish scope above it.
Future<void> _pumpSpanish(WidgetTester tester, Widget child) async {
  final LocaleController controller = LocaleController(initialCode: 'es');
  addTearDown(controller.dispose);

  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);

  await tester.pumpWidget(
    LocaleScope(
      controller: controller,
      child: MaterialApp(
        theme: ThemeData(useMaterial3: true),
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  group('industry data', () {
    test('English list matches content.dart exactly', () {
      // The English page is the source of truth: 20 industries, in order.
      final List<IndustryEntry> rows = industryEntriesFor(
        const SiteStrings('en'),
      );
      expect(rows, hasLength(industries.length));
      expect(rows, hasLength(20));
      for (int i = 0; i < industries.length; i++) {
        expect(rows[i].name, industries[i].name);
        expect(rows[i].detail, industries[i].detail);
      }
      // The audit's example: Local services was the missing twentieth entry.
      expect(rows.last.name, 'Local services');
      expect(
        rows.last.detail,
        'Enquiries, quotes, bookings and repeat business.',
      );
    });

    test('Spanish list covers all twenty, including Local services', () {
      final List<IndustryEntry> rows = industryEntriesFor(
        const SiteStrings('es'),
      );
      expect(rows, hasLength(20));
      expect(rows.last.name, 'Servicios locales');
      expect(
        rows.last.detail,
        'Consultas, presupuestos, reservas y clientes que vuelven.',
      );
      // Order is preserved, so a row never pairs one language's name with the
      // other language's description.
      expect(rows.first.name, 'Construcción y oficios');
      expect(rows[1].name, 'Fabricación');
      expect(rows[18].name, 'Operaciones empresariales');
    });

    test('the Spanish list is not silently English', () {
      final List<IndustryEntry> rows = industryEntriesFor(
        const SiteStrings('es'),
      );
      final List<IndustryEntry> english = industryEntriesFor(
        const SiteStrings('en'),
      );
      for (int i = 0; i < rows.length; i++) {
        expect(
          rows[i].name,
          isNot(english[i].name),
          reason: 'row $i should carry Spanish copy, not the English name',
        );
        expect(rows[i].detail, isNot(english[i].detail));
      }
    });

    test('an unsupported locale falls back to English', () {
      final List<IndustryEntry> rows = industryEntriesFor(
        const SiteStrings('de'),
      );
      expect(rows, hasLength(20));
      expect(rows.first.name, industries.first.name);
      expect(rows.last.name, 'Local services');
    });
  });

  group('IndustryDirectory', () {
    testWidgets('lists every industry in English by default', (
      WidgetTester tester,
    ) async {
      await _pump(tester, IndustryDirectory(go: (_) {}));

      expect(
        find.text('20 industries. Examples, not a closed list.'),
        findsOneWidget,
      );
      for (final Industry industry in industries) {
        expect(
          find.byKey(ValueKey<String>('industry-row-${industry.name}')),
          findsOneWidget,
        );
      }
      // No filter yet, so there is nothing to clear.
      expect(find.byKey(const ValueKey<String>('industry-clear')), findsNothing);
    });

    testWidgets('search narrows the list and can be cleared', (
      WidgetTester tester,
    ) async {
      await _pump(tester, IndustryDirectory(go: (_) {}));

      await tester.enterText(
        find.byKey(const ValueKey<String>('industry-search')),
        'quotes',
      );
      await tester.pumpAndSettle();

      // Construction and Local services both mention quotes.
      expect(find.text('Showing 2 of 20'), findsOneWidget);
      expect(
        find.byKey(
          const ValueKey<String>('industry-row-Construction and trades'),
        ),
        findsOneWidget,
      );
      expect(
        find.byKey(const ValueKey<String>('industry-row-Retail')),
        findsNothing,
      );

      await tester.tap(find.byKey(const ValueKey<String>('industry-clear')));
      await tester.pumpAndSettle();

      expect(find.text('Showing 20 of 20'), findsOneWidget);
      expect(
        find.byKey(const ValueKey<String>('industry-row-Retail')),
        findsOneWidget,
      );
    });

    testWidgets('search ignores accents and matches Spanish copy', (
      WidgetTester tester,
    ) async {
      await _pumpSpanish(tester, IndustryDirectory(go: (_) {}));

      await tester.enterText(
        find.byKey(const ValueKey<String>('industry-search')),
        'construccion',
      );
      await tester.pumpAndSettle();

      expect(find.text('Mostrando 1 de 20'), findsOneWidget);
      expect(find.text('Construcción y oficios'), findsOneWidget);
    });

    testWidgets('an empty result offers the contact route', (
      WidgetTester tester,
    ) async {
      final List<String> routes = <String>[];
      await _pump(tester, IndustryDirectory(go: routes.add));

      await tester.enterText(
        find.byKey(const ValueKey<String>('industry-search')),
        'zzzz',
      );
      await tester.pumpAndSettle();

      expect(find.text('No industry matches "zzzz"'), findsOneWidget);

      await tester.tap(find.byKey(const ValueKey<String>('industry-contact')));
      await tester.pumpAndSettle();
      expect(routes, <String>['/contact']);
    });

    testWidgets('rows and the solutions link navigate', (
      WidgetTester tester,
    ) async {
      final List<String> routes = <String>[];
      await _pump(tester, IndustryDirectory(go: routes.add));

      final Finder row = find.byKey(
        const ValueKey<String>('industry-row-Healthcare and wellness'),
      );
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await tester.pumpAndSettle();
      expect(routes, <String>['/contact']);

      final Finder solutions = find.byKey(
        const ValueKey<String>('industry-solutions'),
      );
      await tester.ensureVisible(solutions);
      await tester.pumpAndSettle();
      await tester.tap(solutions);
      await tester.pumpAndSettle();
      expect(routes, <String>['/contact', '/solutions']);
    });

    testWidgets('Spanish labels and rows appear when translated', (
      WidgetTester tester,
    ) async {
      await _pumpSpanish(tester, IndustryDirectory(go: (_) {}));

      expect(
        find.text('20 sectores. Ejemplos, no una lista cerrada.'),
        findsOneWidget,
      );
      expect(find.text('Construcción y oficios'), findsOneWidget);
      // The repaired twentieth entry, which the Spanish list did not carry.
      expect(find.text('Servicios locales'), findsOneWidget);
      expect(find.text('Local services'), findsNothing);
    });
  });
}
