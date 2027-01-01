import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/es_pages.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/screens.dart';

Future<LocaleController> _show(
  WidgetTester tester,
  String path,
  List<String> visits, {
  double scale = 1,
}) async {
  await tester.binding.setSurfaceSize(const Size(320, 760));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final locale = LocaleController(save: (_) async => true);
  addTearDown(locale.dispose);
  await tester.pumpWidget(LocaleScope(
    controller: locale,
    child: MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)),
        child: child!,
      ),
      home: Scaffold(
        body: SingleChildScrollView(
          child: screenFor(path, visits.add, (slug, title) async {
            fail('Reading a page must not open an enquiry.');
          }),
        ),
      ),
    ),
  ));
  await tester.pumpAndSettle();
  expect(tester.takeException(), isNull);
  return locale;
}

void main() {
  testWidgets('the privacy draft explains both choices and browser storage',
      (tester) async {
    final locale = await _show(tester, '/privacy', []);
    expect(tester.getSemantics(find.text('Privacy policy')).flagsCollection.isHeader,
        isTrue);
    expect(find.textContaining('optional and starts unchecked'), findsOneWidget);
    expect(find.textContaining('sends no email'), findsOneWidget);
    expect(find.textContaining('local storage'), findsOneWidget);
    expect(find.textContaining('clipboard'), findsOneWidget);
    expect(find.text('Copy email'), findsOneWidget);
    await locale.select('es');
    await tester.pumpAndSettle();
    expect(esPrivacySections, hasLength(privacySections.length));
    expect(find.text('Privacy policy'), findsNothing);
    expect(find.text('Política de privacidad'), findsOneWidget);
    expect(find.textContaining('Borrador.'), findsOneWidget);
    expect(find.textContaining('opcional y está desmarcada'), findsOneWidget);
    expect(find.textContaining('no envía correos'), findsOneWidget);
    expect(find.textContaining('almacenamiento local'), findsOneWidget);
    expect(find.textContaining('portapapeles'), findsOneWidget);
    expect(find.text('Copiar correo'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a missing page offers both directories in the selected language',
      (tester) async {
    final visits = <String>[];
    final locale = await _show(tester, '/services/missing', visits, scale: 2);
    expect(find.text('That page is not here'), findsOneWidget);
    await locale.select('es');
    await tester.pumpAndSettle();
    expect(find.text('Página no encontrada'), findsOneWidget);
    for (final label in ['Todos los productos', 'Todos los servicios']) {
      final link = find.text(label);
      await tester.ensureVisible(link);
      await tester.pumpAndSettle();
      expect(link.hitTestable(), findsOneWidget);
      await tester.tap(link);
      await tester.pumpAndSettle();
    }
    expect(visits, ['/products', '/services']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('large text leaves each ecosystem product and stage visible',
      (tester) async {
    final locale = await _show(tester, '/ecosystem', [], scale: 2);
    for (final code in ['en', 'es']) {
      await locale.select(code);
      await tester.pumpAndSettle();
      expect(find.byType(StageBadge), findsNWidgets(products.length));
      for (final product in products) {
        final panel = find.ancestor(
          of: find.text(product.name),
          matching: find.byType(Panel),
        );
        final stage = locale.strings.status(
          product.stage == 'planned' ? 'planned' : 'inDevelopment',
          product.stageLabel,
        );
        expect(find.descendant(of: panel, matching: find.text(stage)), findsOneWidget);
      }
      expect(tester.takeException(), isNull);
    }
  });
}
