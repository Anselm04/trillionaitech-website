// Regression tests for the service finder's accessibility tree.
//
// The finder used to wrap each goal choice in a bare `Semantics(selected: ...)`
// around a `TextButton`. A `TextButton` is already a semantics boundary, so the
// selected flag landed on an ancestor node while the label and the tap action
// stayed on the button: a screen reader met a nameless "selected" node and a
// separate, unselected button. These tests pin the repaired shape — one node
// per choice, carrying the visible (localised) label, the button role, the
// selected state and the tap action — and check that keyboard focus survives
// activation and that resetting clears the selection again.

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/service_finder.dart';

/// Pumps the finder on a phone-sized surface and returns the paths it opens.
///
/// [locale] is null for the default English build, which is also the case with
/// no [LocaleScope] above the widget.
Future<List<String>> _pump(WidgetTester tester, {String? locale}) async {
  final List<String> opened = <String>[];

  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);

  final Widget app = MaterialApp(
    theme: ThemeData(useMaterial3: true),
    home: Scaffold(
      body: SingleChildScrollView(child: ServiceFinder(go: opened.add)),
    ),
  );

  if (locale == null) {
    await tester.pumpWidget(app);
  } else {
    final LocaleController controller = LocaleController(initialCode: locale);
    addTearDown(controller.dispose);
    await tester.pumpWidget(LocaleScope(controller: controller, child: app));
  }
  await tester.pumpAndSettle();
  return opened;
}

/// The text a visitor actually reads on a goal choice.
String _visibleLabel(WidgetTester tester, String slug) {
  final Finder text = find.descendant(
    of: find.byKey(ValueKey<String>('goal-$slug')),
    matching: find.byType(Text),
  );
  return tester.widget<Text>(text.first).data!;
}

/// Asserts a choice exposes exactly one actionable node with its own label,
/// the button role, a selected state and a tap action.
void _expectChoice(
  SemanticsTester semantics,
  String label, {
  required bool selected,
  String? reason,
}) {
  final Iterable<SemanticsNode> nodes = semantics.nodesWith(
    label: label,
    actions: <SemanticsAction>[SemanticsAction.tap],
  );
  expect(
    nodes,
    hasLength(1),
    reason: reason ?? 'exactly one actionable node labelled "$label"',
  );
  expect(
    nodes.single,
    matchesSemantics(
      label: label,
      isButton: true,
      hasSelectedState: true,
      isSelected: selected,
      hasTapAction: true,
    ),
    reason: reason ?? 'one button node for "$label" (selected: $selected)',
  );
}

/// The slug of the goal choice that currently holds keyboard focus, if any.
String? _focusedSlug() {
  final BuildContext? context = FocusManager.instance.primaryFocus?.context;
  if (context == null) return null;
  String? slug;
  context.visitAncestorElements((Element ancestor) {
    final Key? key = ancestor.widget.key;
    if (key is ValueKey<String> && key.value.startsWith('goal-')) {
      slug = key.value.substring('goal-'.length);
      return false;
    }
    return true;
  });
  return slug;
}

Future<void> _tapKey(WidgetTester tester, String slug) async {
  final Finder target = find.byKey(ValueKey<String>('goal-$slug'));
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  await tester.tap(target);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('every choice is one labelled, actionable button node',
      (WidgetTester tester) async {
    final SemanticsTester semantics = SemanticsTester(tester);
    addTearDown(semantics.dispose);
    await _pump(tester);

    expect(services, isNotEmpty);
    for (final Service service in services) {
      final String label = _visibleLabel(tester, service.slug);
      expect(label, isNotEmpty, reason: '${service.slug} has visible text');
      _expectChoice(semantics, label, selected: false);
    }
  });

  testWidgets('choosing marks that choice selected and leaves the rest alone',
      (WidgetTester tester) async {
    final SemanticsTester semantics = SemanticsTester(tester);
    addTearDown(semantics.dispose);
    await _pump(tester);

    const String slug = 'website-development';
    await _tapKey(tester, slug);

    for (final Service service in services) {
      _expectChoice(
        semantics,
        _visibleLabel(tester, service.slug),
        selected: service.slug == slug,
        reason: '${service.slug} after choosing $slug',
      );
    }
  });

  testWidgets('reset clears the selection again', (WidgetTester tester) async {
    final SemanticsTester semantics = SemanticsTester(tester);
    addTearDown(semantics.dispose);
    await _pump(tester);

    const String slug = 'website-development';
    await _tapKey(tester, slug);
    _expectChoice(semantics, _visibleLabel(tester, slug), selected: true);

    final Finder reset = find.widgetWithText(OutlinedButton, 'Reset');
    await tester.ensureVisible(reset);
    await tester.pumpAndSettle();
    await tester.tap(reset);
    await tester.pumpAndSettle();

    for (final Service service in services) {
      _expectChoice(
        semantics,
        _visibleLabel(tester, service.slug),
        selected: false,
        reason: '${service.slug} after reset',
      );
    }
  });

  testWidgets('keyboard focus stays on the choice it activates',
      (WidgetTester tester) async {
    final SemanticsTester semantics = SemanticsTester(tester);
    addTearDown(semantics.dispose);
    await _pump(tester);

    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();

    final String? focused = _focusedSlug();
    expect(focused, isNotNull, reason: 'Tab reaches a goal choice');

    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();

    expect(_focusedSlug(), focused, reason: 'focus stays on the choice');
    _expectChoice(
      semantics,
      _visibleLabel(tester, focused!),
      selected: true,
      reason: '$focused activated from the keyboard',
    );
  });

  testWidgets('the chosen service opens its own page',
      (WidgetTester tester) async {
    final List<String> opened = await _pump(tester);

    const String slug = 'website-development';
    await _tapKey(tester, slug);

    final Finder open = find.widgetWithText(FilledButton, 'Open this service');
    await tester.ensureVisible(open);
    await tester.pumpAndSettle();
    await tester.tap(open);
    await tester.pumpAndSettle();

    expect(opened, <String>['/services/$slug']);
  });

  testWidgets('Spanish visitors get the Spanish labels on the same node',
      (WidgetTester tester) async {
    final SemanticsTester semantics = SemanticsTester(tester);
    addTearDown(semantics.dispose);

    await _pump(tester);
    final String english = _visibleLabel(tester, 'website-development');

    await _pump(tester, locale: 'es');
    final String spanish = _visibleLabel(tester, 'website-development');

    expect(spanish, isNot(equals(english)),
        reason: 'the Spanish build shows Spanish service copy');
    _expectChoice(semantics, spanish, selected: false);
  });
}
