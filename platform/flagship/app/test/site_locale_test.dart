import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/es_pages.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/router.dart';
import 'package:trillionai_flagship/screens.dart';

void main() {
  testWidgets('footer links switch language without changing destinations', (tester) async {
    final locale = LocaleController(initialCode: 'es', save: (_) async => true);
    addTearDown(locale.dispose);
    final routes = <String>[];
    await tester.pumpWidget(LocaleScope(controller: locale, child: MaterialApp(
      home: Scaffold(body: SiteFooter(go: routes.add)),
    )));
    for (final text in ['Privacidad', 'Términos', 'Contacto']) {
      await tester.tap(find.text(text));
      await tester.pumpAndSettle();
    }
    expect(routes, ['/privacy', '/terms', '/contact']);
    await locale.select('en');
    await tester.pumpAndSettle();
    for (final text in ['Privacy', 'Terms', 'Contact']) {
      expect(find.text(text), findsOneWidget);
    }
    expect(tester.takeException(), isNull);
  });

  testWidgets('Spanish discovery pages retain every step and oversight note', (tester) async {
    final locale = LocaleController(initialCode: 'es', save: (_) async => true);
    addTearDown(locale.dispose);
    expect(esStages.map((s) => s.step), lifecycleStages.map((s) => s.step));
    expect(esAbout, hasLength(aboutParagraphs.length));
    expect(esOversight, hasLength(oversightNotes.length));
    await tester.pumpWidget(LocaleScope(controller: locale, child: MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: Column(children: [
        EcosystemScreen(go: (_) {}),
        SolutionsScreen(go: (_) {}),
        AboutScreen(go: (_) {}),
      ]))),
    )));
    for (final text in [...esWorkflow, ...esAbout, ...esStages.map((s) => s.description)]) {
      expect(find.text(text), findsOneWidget);
    }
    await locale.select('en');
    await tester.pumpAndSettle();
    expect(find.text('One ecosystem, nine products'), findsOneWidget);
    expect(find.text('Customer follow-up'), findsOneWidget);
    expect(find.text(aboutParagraphs.first), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
