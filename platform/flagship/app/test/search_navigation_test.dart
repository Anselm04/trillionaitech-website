import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/router.dart';

Future<void> _pumpSite(
  WidgetTester tester, {
  required Size size,
  String language = 'en',
  ValueChanged<String>? go,
  VoidCallback? toggle,
}) async {
  await tester.binding.setSurfaceSize(size);
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final locale = LocaleController(initialCode: language);
  addTearDown(locale.dispose);
  await tester.pumpWidget(LocaleScope(
    controller: locale,
    child: MaterialApp(
      home: SiteShell(
        current: '/',
        go: go ?? (_) {},
        homeBuilder: (_, go) => TextButton(
          autofocus: true,
          onPressed: () => go('/products'),
          child: const Text('Home action'),
        ),
        enquire: (_, name) async {},
        onThemeToggle: toggle ?? () {},
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

Future<void> _shortcut(WidgetTester tester, LogicalKeyboardKey modifier) async {
  await tester.sendKeyDownEvent(modifier);
  try {
    await tester.sendKeyEvent(LogicalKeyboardKey.keyK);
  } finally {
    await tester.sendKeyUpEvent(modifier);
  }
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('Spanish search and all phone controls fit at 320px', (tester) async {
    var toggles = 0;
    await _pumpSite(tester,
        size: const Size(320, 640), language: 'es', toggle: () => toggles++);
    expect(tester.takeException(), isNull);
    expect(find.byTooltip('Buscar').hitTestable(), findsOneWidget);
    expect(find.byTooltip('Abrir menú').hitTestable(), findsOneWidget);
    expect(find.byType(SiteLanguageButton).hitTestable(), findsOneWidget);
    await tester.tap(find.byType(SiteThemeButton));
    await tester.pumpAndSettle();
    expect(toggles, 1);

    await tester.tap(find.byTooltip('Buscar'));
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    expect(find.byTooltip('Buscar').hitTestable(), findsOneWidget);
  });

  testWidgets('desktop search leaves primary navigation usable', (tester) async {
    final visited = <String>[];
    await _pumpSite(tester, size: const Size(1440, 900), go: visited.add);
    expect(find.byTooltip('Open menu'), findsNothing);
    await tester.tap(find.byTooltip('Search'));
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    expect(visited, isEmpty);
    await tester.tap(find.text('Products'));
    await tester.pumpAndSettle();
    expect(visited, ['/products']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Ctrl and Cmd K open one dialog from the page and allow reopening',
      (tester) async {
    await _pumpSite(tester, size: const Size(900, 640));
    expect(Focus.of(tester.element(find.text('Home action'))).hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.keyK);
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    for (final key in [LogicalKeyboardKey.controlLeft, LogicalKeyboardKey.metaLeft]) {
      await _shortcut(tester, key);
      expect(find.byType(TextField), findsOneWidget);
      await _shortcut(tester, key);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Home action').hitTestable(), findsOneWidget);
    }
    expect(tester.takeException(), isNull);
  });

  testWidgets('search shortcut never covers an open menu', (tester) async {
    final visited = <String>[];
    await _pumpSite(tester, size: const Size(320, 640), go: visited.add);
    await tester.tap(find.byTooltip('Open menu'));
    await tester.pumpAndSettle();
    await _shortcut(tester, LogicalKeyboardKey.controlLeft);
    expect(find.byType(TextField), findsNothing);
    await tester.tap(find.text('Products'));
    await tester.pumpAndSettle();
    expect(visited, ['/products']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('search only returns published routes, filters and recovers from an empty match',
      (tester) async {
    final visited = <String>[];
    await _pumpSite(tester, size: const Size(390, 850), go: visited.add);
    await tester.tap(find.byTooltip('Search'));
    await tester.pumpAndSettle();
    for (final path in allRoutes) {
      expect(find.byKey(ValueKey('search-result-$path')), findsOneWidget);
    }
    await tester.enterText(find.byType(TextField), 'zz-no-such-page');
    await tester.pumpAndSettle();
    expect(find.text('No matches'), findsOneWidget);
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(visited, isEmpty);
    await tester.enterText(find.byType(TextField), ' appFORGE  ');
    await tester.pumpAndSettle();
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(visited, ['/products/appforge']);
    expect(find.byType(TextField), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Spanish search matches accent-free words and selects the service',
      (tester) async {
    final visited = <String>[];
    await _pumpSite(tester, size: const Size(640, 320), language: 'es', go: visited.add);
    await tester.tap(find.byTooltip('Buscar'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'rediseNO web');
    await tester.pumpAndSettle();
    final result = find.byKey(const ValueKey('search-result-/services/website-redesign'));
    await tester.ensureVisible(result);
    await tester.pumpAndSettle();
    await tester.tap(result);
    await tester.pumpAndSettle();
    expect(visited, ['/services/website-redesign']);
    expect(tester.takeException(), isNull);
  });
}
