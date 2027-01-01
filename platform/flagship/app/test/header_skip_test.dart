import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/router.dart';

void main() {
  for (final code in ['en', 'es']) {
    testWidgets('first Tab skips the real $code header and reaches the page',
        (tester) async {
      final locale = LocaleController(initialCode: code);
      addTearDown(locale.dispose);
      await tester.binding.setSurfaceSize(
          code == 'en' ? const Size(1440, 900) : const Size(320, 640));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final target = FocusNode();
      addTearDown(target.dispose);
      var activations = 0;
      await tester.pumpWidget(LocaleScope(
        controller: locale,
        child: MaterialApp(
          home: SiteShell(
            current: '/',
            go: (_) => fail('The header intercepted the skip action'),
            homeBuilder: (_, go) => TextButton(
              focusNode: target,
              onPressed: () => activations++,
              child: const Text('Start a project'),
            ),
            enquire: (_, name) async => fail('Unexpected form'),
            onThemeToggle: () => fail('Unexpected theme change'),
          ),
        ),
      ));
      await tester.pumpAndSettle();
      expect(target.hasFocus, isFalse);
      const label = 'Start a project';
      final before = tester.getTopLeft(find.text(label));
      Future<void> press(LogicalKeyboardKey key) async {
        await tester.sendKeyEvent(key);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      }

      await press(LogicalKeyboardKey.tab);
      final skip = find.text(code == 'es' ? 'Saltar al contenido' : 'Skip to content');
      expect(skip.hitTestable(), findsOneWidget);
      expect(tester.getTopLeft(find.text(label)), before);
      await press(LogicalKeyboardKey.enter);
      expect(activations, 0);
      await press(LogicalKeyboardKey.tab);
      expect(target.hasPrimaryFocus, isTrue);
      await press(LogicalKeyboardKey.enter);
      expect(activations, 1);
    });
  }
}
