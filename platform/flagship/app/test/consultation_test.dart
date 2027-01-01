import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/consultation.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/main.dart' show Enquiry;
import 'package:trillionai_flagship/screens.dart';

Finder _field(String name) => find.byKey(ValueKey('consult-$name'));

Future<void> _press(WidgetTester tester, String key) async {
  final field = _field(key);
  await tester.ensureVisible(field);
  await tester.pumpAndSettle();
  await tester.tap(field);
  await tester.pumpAndSettle();
  expect(tester.takeException(), isNull);
}

String _draft(WidgetTester tester) =>
    tester.widget<SelectableText>(_field('draft')).data!;

Future<LocaleController> _show(WidgetTester tester, ReviewBrief review,
    {double scale = 1}) async {
  final locale = LocaleController(save: (_) async => true);
  addTearDown(locale.dispose);
  await tester.binding.setSurfaceSize(Size(scale > 1 ? 320 : 800, 800));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(LocaleScope(
    controller: locale,
    child: MaterialApp(
      home: Scaffold(
        body: Builder(builder: (context) => MediaQuery(
          data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)),
          child: SingleChildScrollView(
            child: screenFor('/contact', (_) {}, (_, name) async {
              fail('Planning should never submit a general enquiry');
            }, reviewBrief: review),
          ),
        )),
      ),
    ),
  ));
  await tester.pumpAndSettle();
  return locale;
}

void main() {
  testWidgets('planning stays local until review and uses the service subject',
      (tester) async {
    final reviews = <List<String>>[];
    final locale = await _show(tester, (subject, title, draft) async {
      reviews.add([subject, title, draft]);
    }, scale: 2);
    expect(find.text('Send an enquiry'), findsOneWidget);
    await _press(tester, 'start');
    await _press(tester, 'marketing');
    expect(tester.widget<FilledButton>(_field('preview')).onPressed, isNull);
    await _press(tester, 'existing');
    await tester.enterText(_field('goal'), '👨‍👩‍👧‍👦' * 400);
    await tester.pumpAndSettle();
    expect(find.textContaining('Shorten your goal'), findsOneWidget);
    expect(tester.widget<FilledButton>(_field('preview')).onPressed, isNull);
    await tester.enterText(_field('goal'), 'More customers for a fictional bakery');
    await tester.pumpAndSettle();
    await _press(tester, 'preview');
    final english = _draft(tester);
    expect(english, contains('More customers for a fictional bakery'));
    expect(english, contains('Suggested next steps'));
    expect(reviews, isEmpty);
    await locale.select('es');
    await tester.pumpAndSettle();
    expect(_draft(tester), contains('Próximos pasos propuestos'));
    expect(_draft(tester), contains('More customers for a fictional bakery'));
    await _press(tester, 'edit');
    await _press(tester, 'launch');
    await _press(tester, 'preview');
    expect(_draft(tester), contains('Quiero preparar el lanzamiento'));
    await _press(tester, 'review');
    expect(reviews.single.first, 'service-marketing');
    expect(reviews.single.last, _draft(tester));
    await _press(tester, 'reset');
    expect(_field('draft'), findsNothing);
    await _press(tester, 'start');
    expect(tester.widget<TextField>(_field('goal')).controller!.text, isEmpty);
    expect(tester.widget<FilledButton>(_field('preview')).onPressed, isNull);
  });

  testWidgets('clipboard failure keeps the draft selectable and can be retried',
      (tester) async {
    await _show(tester, (_, name, draft) async => fail('No review requested'));
    await _press(tester, 'start');
    await _press(tester, 'website-development');
    await _press(tester, 'idea');
    await _press(tester, 'preview');
    final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    addTearDown(() => messenger.setMockMethodCallHandler(SystemChannels.platform, null));
    var allow = false;
    String? copied;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') {
        if (!allow) throw PlatformException(code: 'denied');
        copied = call.arguments['text'] as String;
      }
      return null;
    });
    await _press(tester, 'copy');
    expect(copied, isNull);
    expect(find.text('Select the text to copy it manually.'), findsOneWidget);
    allow = true;
    await _press(tester, 'copy');
    expect(copied, _draft(tester));
    expect(find.text('Brief copied.'), findsOneWidget);
  });

  testWidgets('a prefilled enquiry is editable with email blank and consent off',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(820, 1000));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    const draft = 'Suggested next steps for a fictional bakery';
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(body: Enquiry('website-development', 'Website development',
          initialBrief: draft)),
    ));
    final fields = find.byType(TextField);
    expect(tester.widget<TextField>(fields.first).controller!.text, isEmpty);
    expect(tester.widget<TextField>(fields.last).controller!.text, draft);
    expect(find.byType(Checkbox), findsNWidgets(2));
    for (final box in tester.widgetList<Checkbox>(find.byType(Checkbox))) {
      expect(box.value, isFalse);
    }
    expect(tester.widget<FilledButton>(find.byType(FilledButton)).onPressed, isNull);
    await tester.enterText(fields.last, 'An edited draft');
    expect(tester.widget<TextField>(fields.last).controller!.text, 'An edited draft');
  });
}
