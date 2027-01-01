import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/landing_translations.dart';
import 'package:trillionai_flagship/i18n/locale_preference.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/i18n/locales.dart';
import 'package:trillionai_flagship/i18n/strings.dart';
import 'package:trillionai_flagship/router.dart';

void main() {
  test('every partial locale renders the complete set of landing keys', () {
    const codes = ['mi', 'ar', 'zh', 'fr', 'de', 'hi', 'it', 'ja', 'ko', 'pt'];
    expect(supportedLocaleCodes, unorderedEquals(['en', 'es', ...codes]));
    for (final code in codes) {
      final s = SiteStrings.forLocale(code);
      expect(s.localeCode, code);
      expect(LocalePreference.normalise('${code.toUpperCase()}-NZ'), code);
      expect(localeOption(code).flag, isNotEmpty);
      final copy = landingTranslations[code]!;
      expect(copy.length, 37, reason: code);
      for (final entry in copy.entries) {
        final parts = entry.key.split('.');
        final key = parts.last;
        expect(entry.value.trim(), isNotEmpty);
        final translation = switch (parts.first) {
          'nav' => s.nav(key, 'fallback'),
          'hero' => s.hero(key, 'fallback'),
          'a11y' => s.a11y(key, 'fallback'),
          'action' => s.action(key, 'fallback'),
          'status' => s.status(key, 'fallback'),
          _ => throw StateError(entry.key),
        };
        expect(translation, entry.value, reason: '$code ${entry.key}');
      }
      expect(s.pageTitle('products', 'fallback'), s.nav('products', 'missing'));
      expect(s.hero('missing', 'fallback'), 'fallback');
      expect(s.product('appforge'), isNull);
      expect(s.isSpanish, isFalse);
      expect(s.isTranslated, isFalse, reason: 'no inline Spanish for $code');
    }
  });

  test('the picker recognises native names, accents, codes and English names', () {
    expect(localeOption('mi').matches('  Maori  '), isTrue);
    expect(localeOption('mi').matches('te reo'), isTrue);
    expect(localeOption('es').matches('ESPANOL'), isTrue);
    expect(localeOption('ja').matches('日本語'), isTrue);
    expect(localeOption('ja').matches('ja'), isTrue);
    expect(localeOption('ja').matches('Japanese'), isTrue);
    expect(localeOption('ja').matches('Māori'), isFalse);
  });

  testWidgets('a phone visitor can search, recover and restore Māori', (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    var stored = 'en';
    final controller = LocaleController(save: (code) async {
      stored = code;
      return true;
    });
    addTearDown(controller.dispose);
    await tester.pumpWidget(LocaleScope(
      controller: controller,
      child: const MaterialApp(
        home: Scaffold(body: Center(child: SiteLanguageButton())),
      ),
    ));
    await tester.tap(find.byTooltip('Language: English'));
    await tester.pumpAndSettle();
    final field = find.byKey(const ValueKey('language-search'));
    await tester.enterText(field, 'xxxxxx');
    await tester.pumpAndSettle();
    expect(find.text('No matching language.'), findsOneWidget);
    await tester.enterText(field, 'maori');
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('language-es')), findsNothing);
    final option = find.byKey(const ValueKey('language-mi'));
    await tester.ensureVisible(option);
    await tester.pumpAndSettle();
    await tester.tap(option);
    await tester.pumpAndSettle();
    expect(find.byType(SiteLanguageSheet), findsNothing);
    expect(find.byTooltip('Reo: Te reo Māori'), findsOneWidget);
    expect(stored, 'mi');
    final restored = LocaleController(load: () async => stored);
    addTearDown(restored.dispose);
    await restored.restore();
    expect(restored.strings.hero('headline1', 'fallback'), 'Ahakoa te pakihi.');
    expect(restored.strings.nav('products', 'fallback'), 'Ngā hua');
    expect(tester.takeException(), isNull);
  });

  testWidgets('the Arabic picker uses RTL ordering and keeps the English option', (tester) async {
    final controller = LocaleController(initialCode: 'ar');
    addTearDown(controller.dispose);
    await tester.pumpWidget(LocaleScope(
      controller: controller,
      child: const MaterialApp(home: Scaffold(body: SiteLanguageSheet())),
    ));
    final field = find.byKey(const ValueKey('language-search'));
    expect(Directionality.of(tester.element(field)), TextDirection.rtl);
    expect(find.byKey(const ValueKey('language-en')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
