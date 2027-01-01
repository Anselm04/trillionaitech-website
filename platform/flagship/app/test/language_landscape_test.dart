import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/router.dart';

void main() {
  testWidgets('both languages stay reachable on a landscape phone with large text',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(640, 320));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final saved = <String>[];
    final controller = LocaleController(save: (code) async {
      saved.add(code);
      return true;
    });
    addTearDown(controller.dispose);

    await tester.pumpWidget(LocaleScope(
      controller: controller,
      child: MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(
            textScaler: TextScaler.linear(2),
          ),
          child: child!,
        ),
        home: const Scaffold(body: Center(child: SiteLanguageButton())),
      ),
    ));

    for (final code in ['es', 'en']) {
      await tester.tap(find.byType(SiteLanguageButton));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      final option = find.byKey(ValueKey<String>('language-$code'));
      await tester.ensureVisible(option);
      await tester.pumpAndSettle();
      expect(option.hitTestable(), findsOneWidget);
      await tester.tap(option);
      await tester.pumpAndSettle();
      expect(controller.code, code);
      expect(find.byType(SiteLanguageSheet), findsNothing);
      expect(tester.takeException(), isNull);
    }
    expect(saved, ['es', 'en']);
  });
}
