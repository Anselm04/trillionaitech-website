import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/screens.dart';

void main() {
  testWidgets('portfolio and FAQ follow the selected language', (tester) async {
    final locale = LocaleController(initialCode: 'es', save: (_) async => true);
    addTearDown(locale.dispose);
    final translated = locale.strings;
    expect(translated.concepts, hasLength(portfolioConcepts.length));
    expect(translated.faqs, hasLength(faqs.length));
    await tester.pumpWidget(LocaleScope(controller: locale, child: MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: Column(children: [
        PortfolioScreen(go: (_) {}),
        const FaqScreen(),
      ]))),
    )));
    for (final concept in translated.concepts!) {
      expect(find.text(concept.title), findsOneWidget);
    }
    for (final faq in translated.faqs!) {
      expect(find.text(faq.question), findsOneWidget);
    }
    await locale.select('en');
    await tester.pumpAndSettle();
    for (final faq in faqs) {
      expect(find.text(faq.question), findsOneWidget);
    }
    expect(tester.takeException(), isNull);
  });
}
