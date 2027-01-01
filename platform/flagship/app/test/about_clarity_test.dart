import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/screens.dart';

void main() {
  for (final lang in ['en', 'es']) {
    testWidgets('About explains a real job and both next steps at 320px in $lang', (tester) async {
      await tester.binding.setSurfaceSize(const Size(320, 760));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final controller = LocaleController(initialCode: lang);
      addTearDown(controller.dispose);
      final visits = <String>[];
      await tester.pumpWidget(LocaleScope(controller: controller, child: MaterialApp(
        home: Scaffold(body: MediaQuery(
          data: const MediaQueryData(size: Size(320, 760), textScaler: TextScaler.linear(2)),
          child: SingleChildScrollView(child: AboutScreen(go: visits.add)),
        )),
      )));
      await tester.pumpAndSettle();
      final es = lang == 'es';
      expect(find.textContaining('Palmerston North'), findsOneWidget);
      expect(find.textContaining(es ? 'fija el precio' : 'set the price'), findsOneWidget);
      expect(find.textContaining(es ? 'suscripciones aún' : 'subscriptions aren’t open'), findsOneWidget);
      expect(find.textContaining(es ? 'presupuesto por escrito' : 'written estimate'), findsOneWidget);
      for (final key in [find.byType(PrimaryButton), find.byType(OutlineButton)]) {
        await tester.ensureVisible(key);
        await tester.pumpAndSettle();
        await tester.tap(key);
        await tester.pumpAndSettle();
      }
      expect(visits, ['/contact','/services']);
      expect(tester.takeException(), isNull);
    });
  }
}
