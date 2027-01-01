// Tests for language choice persistence.
//
// The store is deliberately tiny so it can be exercised without a browser. The
// web adapter is a separate file and is not imported here, which is the point:
// the persistence logic must be testable with no platform channels at all.

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_choice.dart';

void main() {
  group('supported locales', () {
    test('English and Spanish are supported', () {
      expect(isSupportedLocale('en'), isTrue);
      expect(isSupportedLocale('es'), isTrue);
    });

    test('a language with no translation is not offered', () {
      // The site must not list a language it cannot actually render.
      expect(isSupportedLocale('de'), isFalse);
      expect(isSupportedLocale('ja'), isFalse);
      expect(isSupportedLocale(''), isFalse);
    });

    test('English is the default', () {
      expect(defaultLocaleCode, 'en');
      expect(supportedLocaleCodes, contains('en'));
      expect(supportedLocaleCodes, contains('es'));
    });

    test('each supported locale has a display name', () {
      expect(localeDisplayName('en'), 'English');
      expect(localeDisplayName('es'), 'Español');
    });
  });

  group('reading and writing the choice', () {
    test('a saved choice round trips', () async {
      final store = LocaleChoiceMemoryStore();

      expect(await readLocaleChoice(store), isNull);

      await writeLocaleChoice(store, 'es');
      expect(await readLocaleChoice(store), 'es');

      await writeLocaleChoice(store, 'en');
      expect(await readLocaleChoice(store), 'en');
    });

    test('an unsupported saved value is ignored', () async {
      final store = LocaleChoiceMemoryStore(initial: 'de');
      expect(await readLocaleChoice(store), isNull);
      expect(await rememberedLocale(store), 'en');
    });

    test('a corrupt saved value is ignored', () async {
      final store = LocaleChoiceMemoryStore(initial: '{"locale":"es"}');
      expect(await readLocaleChoice(store), isNull);
      expect(await rememberedLocale(store), 'en');
    });

    test('an empty saved value is ignored', () async {
      final store = LocaleChoiceMemoryStore(initial: '');
      expect(await readLocaleChoice(store), isNull);
    });

    test('storage that throws falls back to the default', () async {
      // A browser with storage blocked throws on read. The site must still
      // render, in English, rather than failing to start.
      final store = LocaleChoiceMemoryStore(failing: true);

      expect(await readLocaleChoice(store), isNull);
      expect(await rememberedLocale(store), 'en');

      // A failed write must not throw into the widget tree either.
      await writeLocaleChoice(store, 'es');
      expect(await rememberedLocale(store), 'en');
    });

    test('a remembered choice is returned as saved', () async {
      final store = LocaleChoiceMemoryStore(initial: 'es');
      expect(await rememberedLocale(store), 'es');
    });
  });

  group('storage key', () {
    test('the language key is separate from the appearance key', () {
      // Sharing a key would make choosing Spanish flip the theme.
      expect(localeChoiceKey, isNot('trillionai-theme'));
      expect(localeChoiceKey, contains('locale'));
    });
  });
}
