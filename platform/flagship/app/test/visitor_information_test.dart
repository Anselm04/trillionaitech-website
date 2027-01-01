import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
  for (final language in ['en', 'es']) {
    testWidgets('purchase support stays separate from general contact in $language',
        (tester) async {
      final es = language == 'es';
      final visits = <String>[];
      final copied = <String>[];
      var allowCopy = false;
      final messenger = tester.binding.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          if (!allowCopy) throw PlatformException(code: 'denied');
          copied.add(call.arguments['text'] as String);
        }
        return null;
      });
      addTearDown(() => messenger.setMockMethodCallHandler(SystemChannels.platform, null));
      final locale = await _show(tester, '/contact', visits, scale: 2);
      await locale.select(language);
      await tester.pumpAndSettle();

      Future<void> reveal(Finder finder) async {
        await tester.ensureVisible(finder);
        await tester.pumpAndSettle();
        expect(finder.hitTestable(), findsOneWidget);
      }

      final heading = find.text(es
          ? 'Ayuda con una compra anterior'
          : 'Help with a previous purchase');
      await reveal(heading);
      expect(tester.getSemantics(heading).flagsCollection.isHeader, isTrue);
      final address = find.byKey(const ValueKey('purchase-support-email'));
      expect(tester.widget<SelectableText>(address).data, 'support@trillionaitech.com');
      final general = find.text(es ? 'Copiar correo' : 'Copy email');
      final support = find.text(es ? 'Copiar correo de soporte' : 'Copy support email');
      expect(general, findsOneWidget);
      expect(support, findsOneWidget);
      for (final label in [
        es ? 'Abrir la aplicación de correo' : 'Open email app',
        es ? 'Abrir el correo para soporte' : 'Open email app for support',
      ]) {
        if (kIsWeb) {
          await reveal(find.text(label));
        } else {
          expect(find.text(label), findsNothing);
        }
      }
      expect(copied, isEmpty);
      await reveal(support);
      await tester.tap(support);
      await tester.pumpAndSettle();
      expect(find.text(es
          ? 'Seleccione y copie la dirección de soporte manualmente.'
          : 'Select and copy the support address manually.'), findsOneWidget);
      expect(tester.widget<SelectableText>(address).data, purchaseSupportEmail);

      allowCopy = true;
      for (final button in [support, general]) {
        await reveal(button);
        await tester.tap(button);
        await tester.pumpAndSettle();
      }
      expect(copied, ['support@trillionaitech.com', 'hello@trillionaitech.com']);
      final policy = find.byKey(const ValueKey('refund-policy'));
      final fallback = find.byKey(const ValueKey('refund-policy-url'));
      expect(fallback, findsNothing);
      await reveal(policy);
      expect(tester.getSemantics(policy).flagsCollection.isLink, isTrue);
      expect(find.textContaining(es ? 'otra pestaña' : 'new tab'), findsOneWidget);
      await tester.tap(policy);
      await tester.pumpAndSettle();
      // The VM has no browser. An explicit tap reveals the same policy URL.
      expect(tester.widget<SelectableText>(fallback).data,
          'https://trillionaitech.com/refunds.html');
      expect(visits, isEmpty);
      expect(tester.takeException(), isNull);
    });
  }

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

  testWidgets('switching language translates every terms section and keeps the draft notice',
      (tester) async {
    final visits = <String>[];
    final locale = await _show(tester, '/terms', visits, scale: 2);
    expect(find.text('Terms of use'), findsOneWidget);
    await locale.select('es');
    await tester.pumpAndSettle();
    final heading = find.text('Términos de uso');
    await tester.ensureVisible(heading);
    await tester.pumpAndSettle();
    expect(tester.getSemantics(heading).flagsCollection.isHeader, isTrue);
    expect(find.text('Terms of use'), findsNothing);
    expect(find.textContaining('Borrador.'), findsOneWidget);
    expect(find.textContaining('siete están en desarrollo y dos están previstos'), findsOneWidget);
    expect(find.textContaining('las consultas no llegan al equipo'), findsOneWidget);
    expect(find.textContaining('debe revisarlos antes de publicarlos'), findsOneWidget);
    expect(esTermsSections, hasLength(termsSections.length));
    for (final section in esTermsSections) {
      expect(find.text(section.title), findsOneWidget);
      expect(find.text(section.body), findsOneWidget);
    }
    for (final section in termsSections) {
      expect(find.text(section.title), findsNothing);
      expect(find.text(section.body), findsNothing);
    }
    await locale.select('en');
    await tester.pumpAndSettle();
    expect(find.text('Términos de uso'), findsNothing);
    expect(find.textContaining('Draft.'), findsOneWidget);
    for (final section in termsSections) {
      expect(find.text(section.body), findsOneWidget);
    }
    expect(visits, isEmpty);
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
