import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/hero.dart';
import 'package:trillionai_flagship/i18n/landing_translations.dart';
import 'package:trillionai_flagship/i18n/locale_preference.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/i18n/locales.dart';
import 'package:trillionai_flagship/i18n/strings.dart';
import 'package:trillionai_flagship/router.dart';

void main() {
  test('every partial locale renders the complete set of landing keys', () {
    final codes = supportedLocaleCodes.where((code) => code != 'en' && code != 'es');
    expect(supportedLocaleCodes.length, 130);
    expect(supportedLocaleCodes.toSet().length, 130);
    expect(landingTranslations.keys, unorderedEquals(['es', ...codes]));
    expect(supportedLocales.where((option) => option.rtl).length, 10);
    for (final option in supportedLocales) {
      final flag = option.flag.runes;
      expect(flag.length, 2, reason: option.code);
      expect(flag.every((c) => c >= 0x1f1e6 && c <= 0x1f1ff), isTrue);
    }
    for (final code in codes) {
      final s = SiteStrings.forLocale(code);
      expect(s.localeCode, code);
      expect(LocalePreference.normalise('${code.toUpperCase()}-NZ'), code);
      expect(localeOption(code).flag, isNotEmpty);
      final copy = landingTranslations[code]!;
      expect(copy.length, 66, reason: code);
      expect(copy.keys, unorderedEquals(landingTranslations['mi']!.keys), reason: code);
      for (final slug in productSlugs) {
        expect(s.local('card.$slug', ''), isNotEmpty, reason: '$code $slug');
      }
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
          'plan' || 'about' || 'card' => s.local(entry.key, 'fallback'),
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

  // Exercise every selection with the actual sheet and homepage, including
  // restoration from storage. Split the matrix to isolate regressions.
  for (var start = 0; start < supportedLocales.length; start += 10) {
    final batch = supportedLocales.skip(start).take(10);
    testWidgets('flag choices change the hero, save and restore from ${batch.first.code}',
        (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      var stored = 'en';
      final controller = LocaleController(save: (code) async {
        stored = code;
        return true;
      });
      addTearDown(controller.dispose);
      await tester.pumpWidget(LocaleScope(
        controller: controller,
        child: MaterialApp(home: Scaffold(body: SingleChildScrollView(
          child: Column(children: [
            const SiteLanguageButton(),
            HeroPanel(onExplore: () {}, onBuild: () {}, onProduct: (_) {}),
          ]),
        ))),
      ));
      for (final option in batch) {
        final code = option.code;
        await tester.tap(find.byType(SiteLanguageButton));
        await tester.pumpAndSettle();
        await tester.enterText(find.byKey(const ValueKey('language-search')), option.englishName);
        await tester.pumpAndSettle();
        final choice = find.byKey(ValueKey('language-$code'));
        await tester.ensureVisible(choice);
        await tester.pumpAndSettle();
        await tester.tap(choice);
        await tester.pumpAndSettle();
        expect(find.byType(SiteLanguageSheet), findsNothing);
        expect(controller.code, code);
        expect(stored, code);
        final reloaded = LocaleController(load: () async => stored);
        await reloaded.restore();
        expect(reloaded.code, code);
        final copy = reloaded.strings;
        final line = copy.hero('headlineItalic', 'One intelligent ecosystem.');
        expect(find.text(line), findsOneWidget, reason: code);
        if (code != 'en') {
          expect(line, isNot('One intelligent ecosystem.'), reason: code);
          expect(find.text('One intelligent ecosystem.'), findsNothing);
        }
        for (final slug in productSlugs) {
          expect(find.byKey(ValueKey('hero-tile-$slug')), findsOneWidget);
        }
        expect(tester.takeException(), isNull, reason: code);
        reloaded.dispose();
      }
    });
  }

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
