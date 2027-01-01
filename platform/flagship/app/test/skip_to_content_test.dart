import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/skip_to_content.dart';

const String _english = 'Skip to main content';
const String _spanish = 'Saltar al contenido principal';
const Key _visibilityKey = ValueKey<String>('skip-to-content-visibility');

Widget _app({
  String label = _english,
  bool emptyContent = false,
  double textScale = 1.0,
}) {
  return MaterialApp(
    home: Builder(
      builder: (BuildContext context) {
        return MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: TextScaler.linear(textScale)),
          child: Scaffold(
            body: SkipToContent(
              label: label,
              header: SizedBox(
                height: 56,
                child: Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Row(
                    children: <Widget>[
                      TextButton(onPressed: () {}, child: const Text('Brand')),
                      TextButton(onPressed: () {}, child: const Text('Menu')),
                    ],
                  ),
                ),
              ),
              child: emptyContent
                  ? const SizedBox.shrink()
                  : Column(
                      children: <Widget>[
                        TextButton(
                          onPressed: () {},
                          child: const Text('First action'),
                        ),
                        TextButton(
                          onPressed: () {},
                          child: const Text('Second action'),
                        ),
                      ],
                    ),
            ),
          ),
        );
      },
    ),
  );
}

FocusNode _nodeOf(WidgetTester tester, String text) =>
    Focus.of(tester.element(find.text(text)));

double _visibility(WidgetTester tester) =>
    tester.widget<Opacity>(find.byKey(_visibilityKey)).opacity;

Future<void> _tab(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  await tester.pumpAndSettle();
}

Future<void> _enter(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.enter);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the skip action is first in focus order and starts hidden',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app());

    expect(_visibility(tester), 0);
    expect(_nodeOf(tester, _english).hasFocus, isFalse);

    await _tab(tester);

    expect(_nodeOf(tester, _english).hasFocus, isTrue);
    expect(_visibility(tester), 1);
  });

  testWidgets('mounting does not steal focus', (WidgetTester tester) async {
    await tester.pumpWidget(_app());
    await tester.pump();

    expect(_nodeOf(tester, _english).hasFocus, isFalse);
    expect(_nodeOf(tester, 'Brand').hasFocus, isFalse);
    expect(_nodeOf(tester, 'First action').hasFocus, isFalse);
    expect(_visibility(tester), 0);
  });

  testWidgets('Enter jumps over the header into the main content',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app());
    await _tab(tester);
    expect(_nodeOf(tester, _english).hasFocus, isTrue);

    await _enter(tester);

    // Focus left the skip action and did not land on any header control.
    expect(_nodeOf(tester, _english).hasFocus, isFalse);
    expect(_nodeOf(tester, 'Brand').hasFocus, isFalse);
    expect(_nodeOf(tester, 'Menu').hasFocus, isFalse);
    // It is on the main area, not yet on a control inside it.
    expect(FocusManager.instance.primaryFocus, isNotNull);
    expect(_nodeOf(tester, 'First action').hasFocus, isFalse);
    expect(_visibility(tester), 0);
  });

  testWidgets('the next Tab after skipping reaches the first actionable child',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app());
    await _tab(tester);
    await _enter(tester);

    await _tab(tester);

    expect(_nodeOf(tester, 'First action').hasFocus, isTrue);
    expect(_nodeOf(tester, 'Second action').hasFocus, isFalse);
    expect(_nodeOf(tester, 'Brand').hasFocus, isFalse);
  });

  testWidgets('a second Tab advances and Shift+Tab returns without trapping focus',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app());
    await _tab(tester);
    await _enter(tester);
    await _tab(tester);
    expect(_nodeOf(tester, 'First action').hasFocus, isTrue);
    await _tab(tester);
    expect(_nodeOf(tester, 'Second action').hasFocus, isTrue);
    await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    try {
      await _tab(tester);
    } finally {
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    }
    expect(_nodeOf(tester, 'First action').hasFocus, isTrue);
  });

  testWidgets('tabbing past the skip action hides it again',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app());
    await _tab(tester);
    expect(_visibility(tester), 1);

    await _tab(tester);

    expect(_nodeOf(tester, _english).hasFocus, isFalse);
    expect(_nodeOf(tester, 'Brand').hasFocus, isTrue);
    expect(_visibility(tester), 0);
  });

  testWidgets('the skip action shows the localised label',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app(label: _spanish));

    expect(find.text(_spanish), findsOneWidget);
    expect(find.text(_english), findsNothing);

    await _tab(tester);

    expect(_nodeOf(tester, _spanish).hasFocus, isTrue);
    expect(_visibility(tester), 1);
  });

  testWidgets('works at 320px with large text', (WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(_app(label: _spanish, textScale: 2.0));
    await _tab(tester);

    expect(tester.takeException(), isNull);
    expect(_nodeOf(tester, _spanish).hasFocus, isTrue);
    expect(_visibility(tester), 1);

    await _enter(tester);
    await _tab(tester);

    expect(tester.takeException(), isNull);
    expect(_nodeOf(tester, 'First action').hasFocus, isTrue);
  });

  testWidgets('empty content does not break the skip action',
      (WidgetTester tester) async {
    await tester.pumpWidget(_app(emptyContent: true));
    await _tab(tester);
    await _enter(tester);
    await _tab(tester);

    expect(tester.takeException(), isNull);
    expect(_nodeOf(tester, 'Brand').hasFocus, isTrue);
    expect(_nodeOf(tester, _english).hasFocus, isFalse);
  });
}
