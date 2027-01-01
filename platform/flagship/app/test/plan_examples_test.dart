import 'dart:ui' show SemanticsAction, Tristate;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/plan_examples.dart';

Future<void> _show(
  WidgetTester tester,
  LocaleController locale,
  List<String> visited, {
  double scale = 1,
}) async {
  await tester.pumpWidget(LocaleScope(
    controller: locale,
    child: MaterialApp(
      home: Scaffold(
        body: Builder(
          builder: (context) => MediaQuery(
            data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: PlanExamples(go: visited.add),
            ),
          ),
        ),
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

Future<void> _press(WidgetTester tester, String key) async {
  final control = find.byKey(ValueKey(key));
  await tester.ensureVisible(control);
  await tester.pumpAndSettle();
  expect(control.hitTestable(), findsOneWidget);
  await tester.tap(control);
  await tester.pumpAndSettle();
  expect(tester.takeException(), isNull);
}

void main() {
  testWidgets('three local examples switch plans, open the right services and reset',
      (tester) async {
    final locale = LocaleController();
    addTearDown(locale.dispose);
    final visited = <String>[];
    await _show(tester, locale, visited);
    expect(find.text('From a rough idea to a working plan'), findsOneWidget);
    expect(find.byKey(const ValueKey('plan-service')), findsNothing);

    const examples = {
      'website-development': 'a bake list',
      'business-automation': 'one approved job sheet',
      'mobile-apps': 'a return visit',
    };
    for (final slug in examples.keys) {
      await _press(tester, 'plan-$slug');
      for (final example in examples.entries) {
        expect(find.textContaining(example.value),
            example.key == slug ? findsOneWidget : findsNothing);
      }
      expect(visited, isEmpty);
      await _press(tester, 'plan-service');
      expect(visited.single, '/services/$slug');
      expect(allRoutes, contains(visited.single));
      visited.clear();
    }
    await _press(tester, 'plan-reset');
    expect(find.byKey(const ValueKey('plan-service')), findsNothing);
    expect(find.textContaining('a return visit'), findsNothing);
    expect(visited, isEmpty);
  });

  testWidgets('the keyboard operates a named choice and exposes its selected state',
      (tester) async {
    final locale = LocaleController();
    addTearDown(locale.dispose);
    await _show(tester, locale, []);
    final choice = find.bySemanticsLabel('Bakery');
    expect(choice, findsOneWidget);
    final node = tester.getSemantics(choice);
    expect(node.flagsCollection.isButton, isTrue);
    expect(node.flagsCollection.isSelected, Tristate.isFalse);
    expect(node.getSemanticsData().hasAction(SemanticsAction.tap), isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(tester.getSemantics(choice).flagsCollection.isSelected, Tristate.isTrue);
    expect(find.textContaining('a bake list'), findsOneWidget);
  });

  testWidgets('a selected plan switches languages on a narrow phone at 200% text',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final locale = LocaleController(save: (_) async => true);
    addTearDown(locale.dispose);
    final visited = <String>[];
    await _show(tester, locale, visited, scale: 2);
    await _press(tester, 'plan-business-automation');
    await locale.select('es');
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('De una idea inicial a un plan de trabajo'), findsOneWidget);
    expect(find.textContaining('una sola orden aprobada'), findsOneWidget);
    expect(find.textContaining('one approved job sheet'), findsNothing);
    expect(find.text('Restablecer'), findsOneWidget);
    await _press(tester, 'plan-service');
    await _press(tester, 'plan-mobile-apps');
    expect(find.textContaining('otra visita'), findsOneWidget);
    await _press(tester, 'plan-service');
    await _press(tester, 'plan-website-development');
    expect(find.textContaining('horario de recogida'), findsOneWidget);
    await _press(tester, 'plan-service');
    expect(visited, [
      '/services/business-automation',
      '/services/mobile-apps',
      '/services/website-development',
    ]);
    await _press(tester, 'plan-reset');
    expect(find.byKey(const ValueKey('plan-reset')), findsNothing);
  });
}
