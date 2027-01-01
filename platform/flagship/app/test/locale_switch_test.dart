// The language switch, as the widgets see it.
//
// `locale_choice_test.dart` covers storage. This covers the layer above it: the
// controller that holds the choice, the scope that publishes it, and the fact
// that a widget reading through the scope rebuilds when the language changes.
//
// The controller is given fake loader and saver functions, so a saved choice, a
// corrupt stored value and a refused write are all exercised without a browser
// and without touching real storage.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/i18n/strings.dart';

/// A widget that renders copy the way the real screens do.
class _Probe extends StatelessWidget {
  const _Probe();

  @override
  Widget build(BuildContext context) {
    final SiteStrings s = LocaleScope.stringsOf(context);
    return Column(
      children: <Widget>[
        Text(s.nav('products', 'Products')),
        Text(s.hero('primaryCta', 'Build My Business')),
        Text(s.languageName),
      ],
    );
  }
}

void main() {
  group('the controller', () {
    test('starts in English before anything is read', () {
      final LocaleController controller = LocaleController();
      expect(controller.code, 'en');
      expect(controller.ready, isFalse);
      expect(controller.isTranslated, isFalse);
    });

    test('restores a saved language', () async {
      final LocaleController controller =
          LocaleController(load: () async => 'es', save: (_) async => true);
      await controller.restore();
      expect(controller.code, 'es');
      expect(controller.ready, isTrue);
      expect(controller.isTranslated, isTrue);
      expect(controller.strings.nav('products', 'Products'), 'Productos');
    });

    test('a corrupt saved value leaves the site in English', () async {
      final LocaleController controller = LocaleController(
          load: () async => '{"locale":"es"}', save: (_) async => true);
      await controller.restore();
      expect(controller.code, 'en');
      expect(controller.ready, isTrue);
    });

    test('a store that throws leaves the site in English', () async {
      final LocaleController controller = LocaleController(
          load: () async => throw StateError('storage blocked'),
          save: (_) async => true);
      await controller.restore();
      expect(controller.code, 'en');
      expect(controller.ready, isTrue);
    });

    test('selecting a language notifies and reports a saved write', () async {
      final List<String> written = <String>[];
      final LocaleController controller = LocaleController(
          load: () async => 'en',
          save: (String code) async {
            written.add(code);
            return true;
          });
      int notifications = 0;
      controller.addListener(() => notifications++);

      expect(await controller.select('es'), isTrue);
      expect(controller.code, 'es');
      expect(written, <String>['es']);
      expect(notifications, 1);
    });

    test('a refused write still switches the page', () async {
      final LocaleController controller =
          LocaleController(load: () async => 'en', save: (_) async => false);
      expect(await controller.select('es'), isFalse);
      expect(controller.code, 'es',
          reason:
              'the choice applies for this visit even when it cannot be saved');
    });

    test('a saver that throws does not escape into the widget tree', () async {
      final LocaleController controller = LocaleController(
          load: () async => 'en',
          save: (_) async => throw StateError('quota exceeded'));
      expect(await controller.select('es'), isFalse);
      expect(controller.code, 'es');
    });

    test('selecting the current language does not notify', () async {
      final LocaleController controller =
          LocaleController(load: () async => 'es', save: (_) async => true);
      await controller.restore();
      int notifications = 0;
      controller.addListener(() => notifications++);
      await controller.select('es');
      expect(notifications, 0);
    });

    test('an unpublished code is normalised before it is stored', () async {
      final List<String> written = <String>[];
      final LocaleController controller = LocaleController(
          load: () async => 'en',
          save: (String code) async {
            written.add(code);
            return true;
          });
      await controller.select('klingon');
      expect(controller.code, 'en');
      expect(written, <String>['en']);
    });
  });

  group('the scope', () {
    testWidgets('renders English with no scope above it', (tester) async {
      await tester.pumpWidget(const MaterialApp(home: Scaffold(body: _Probe())));
      expect(find.text('Products'), findsOneWidget);
      expect(find.text('Build My Business'), findsOneWidget);
      expect(find.text('English'), findsOneWidget);
    });

    testWidgets('renders the scoped language', (tester) async {
      final LocaleController controller =
          LocaleController(load: () async => 'es', save: (_) async => true);
      await controller.restore();

      await tester.pumpWidget(MaterialApp(
        home: LocaleScope(
          controller: controller,
          child: const Scaffold(body: _Probe()),
        ),
      ));

      expect(find.text('Productos'), findsOneWidget);
      expect(find.text('Construir mi negocio'), findsOneWidget);
      expect(find.text('Español'), findsOneWidget);
    });

    testWidgets('a language change rebuilds every reader', (tester) async {
      final LocaleController controller =
          LocaleController(load: () async => 'en', save: (_) async => true);
      await controller.restore();

      await tester.pumpWidget(MaterialApp(
        home: LocaleScope(
          controller: controller,
          child: const Scaffold(body: _Probe()),
        ),
      ));
      expect(find.text('Products'), findsOneWidget);

      await controller.select('es');
      await tester.pumpAndSettle();

      expect(find.text('Products'), findsNothing);
      expect(find.text('Productos'), findsOneWidget);

      await controller.select('en');
      await tester.pumpAndSettle();
      expect(find.text('Products'), findsOneWidget);
    });
  });
}
