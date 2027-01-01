import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/screens.dart';

void main() {
  for (final lang in ['en', 'es']) {
    for (final mobile in [true, false]) {
      final size = mobile ? const Size(320, 760) : const Size(1440, 900);
      testWidgets('About headings, example, availability and three links in $lang at $size', (tester) async {
        await tester.binding.setSurfaceSize(size);
        addTearDown(() => tester.binding.setSurfaceSize(null));
        final controller = LocaleController(initialCode: lang);
        addTearDown(controller.dispose);
        final visits = <String>[];
        await tester.pumpWidget(LocaleScope(controller: controller, child: MaterialApp(
          theme: mobile ? ThemeData.light() : ThemeData.dark(),
          home: Scaffold(body: MediaQuery(
            data: MediaQueryData(size: size, textScaler: TextScaler.linear(mobile ? 2 : 1)),
            child: SingleChildScrollView(child: AboutScreen(go: visits.add)),
          )),
        )));
        await tester.pumpAndSettle();
        final es = lang == 'es';
        for (final heading in [
          es ? 'Sitios web y aplicaciones para pequeñas empresas' : 'Websites and apps for small businesses',
          es ? 'Un ejemplo de un taller de reparaciones' : 'An example from a repair shop',
          es ? '¿Qué ofrecemos hoy?' : 'What’s available today?',
          es ? '¿Cómo empezar?' : 'How do I get started?',
        ]) {
          final title = find.text(heading);
          expect(title, findsOneWidget);
          expect(find.ancestor(of: title, matching: find.byWidgetPredicate(
            (w) => w is Semantics && w.properties.header == true,
          )), findsWidgets);
        }
        for (final phrase in [
          'Palmerston North',
          es ? 'fija el precio' : 'set the price',
          es ? 'su web envía un recordatorio' : 'your website sends the customer a reminder',
          es ? 'siete productos y tenemos dos' : 'seven software products and planning two',
          es ? 'suscripciones aún' : 'subscriptions aren’t open',
          es ? 'presupuesto por escrito' : 'written estimate',
        ]) {
          expect(find.textContaining(phrase), findsOneWidget);
        }
        for (final label in [
          es ? 'Comparar precios de productos' : 'Compare product prices',
          es ? 'Cuéntenos su idea' : 'Tell us about your project',
          es ? 'Ver servicios' : 'Explore our services',
        ]) {
          final action = find.text(label);
          expect(action, findsOneWidget);
          await tester.ensureVisible(action);
          await tester.pumpAndSettle();
          await tester.tap(action);
          await tester.pumpAndSettle();
        }
        expect(visits, ['/products', '/contact', '/services']);
        expect(tester.takeException(), isNull);
      });
    }
  }
}
