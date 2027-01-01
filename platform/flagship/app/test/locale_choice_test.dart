// Language choice persistence.
//
// The contract lives in `lib/i18n/locale_preference.dart` and the registry of
// languages this build can render lives in `lib/i18n/locales.dart`. These tests
// pin both, and pin their agreement: a language the picker offers but the
// preference layer rejects (or the reverse) is a bug the visitor sees as a
// language that silently does nothing.
//
// They run on the Dart VM, so they exercise the native stub adapter: no
// storage, no persistence. That is deliberate. The contract under test is "a
// missing, blocked or corrupt store never throws and never yields a language
// this build cannot render", which is exactly what the stub represents. The web
// adapter is covered by the browser qualification script.

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_preference.dart';
import 'package:trillionai_flagship/i18n/locales.dart';

void main() {
  group('the registry of published languages', () {
    test('English and Spanish are the languages this build renders', () {
      expect(isSupportedLocale('en'), isTrue);
      expect(isSupportedLocale('es'), isTrue);
    });

    test('a language with no translation is not offered', () {
      // The site must not list a language it cannot actually render.
      expect(isSupportedLocale('de'), isFalse);
      expect(isSupportedLocale('ja'), isFalse);
      expect(isSupportedLocale('mi'), isFalse);
      expect(isSupportedLocale(''), isFalse);
    });

    test('English is the default and comes first', () {
      expect(defaultLocaleCode, 'en');
      expect(supportedLocaleCodes.first, 'en');
      expect(supportedLocaleCodes, contains('es'));
    });

    test('every published language has a name and an English name', () {
      expect(localeDisplayName('en'), 'English');
      expect(localeDisplayName('es'), 'Español');
      expect(localeEnglishName('es'), 'Spanish');
      for (final LocaleOption option in supportedLocales) {
        expect(option.name.trim(), isNotEmpty, reason: option.code);
        expect(option.englishName.trim(), isNotEmpty, reason: option.code);
      }
    });

    test('an unknown code falls back to English rather than throwing', () {
      expect(localeDisplayName('klingon'), 'English');
      expect(localeEnglishName('klingon'), 'English');
    });

    test('the preference layer offers exactly the registry', () {
      // Two lists that can drift apart is how a picker ends up offering a
      // language the preference layer then throws away.
      expect(LocalePreference.supported, supportedLocaleCodes);
    });
  });

  group('normalise', () {
    test('keeps a published language', () {
      expect(LocalePreference.normalise('en'), 'en');
      expect(LocalePreference.normalise('es'), 'es');
    });

    test('reduces regional and mixed-case forms to the base language', () {
      expect(LocalePreference.normalise('es-NZ'), 'es');
      expect(LocalePreference.normalise('ES_es'), 'es');
      expect(LocalePreference.normalise('  es  '), 'es');
      expect(LocalePreference.normalise('en-GB'), 'en');
    });

    test('falls back to English for anything unusable', () {
      expect(LocalePreference.normalise(null), 'en');
      expect(LocalePreference.normalise(''), 'en');
      expect(LocalePreference.normalise('   '), 'en');
      expect(LocalePreference.normalise('klingon'), 'en');
      expect(LocalePreference.normalise('de'), 'en');
    });

    test('falls back to English for a corrupt stored value', () {
      expect(LocalePreference.normalise('{"locale":"es"}'), 'en');
      expect(LocalePreference.normalise('null'), 'en');
      expect(LocalePreference.normalise('\u0000es'), 'en');
    });

    test('always returns a language the registry publishes', () {
      for (final String? raw in <String?>[
        null,
        '',
        ' ',
        'es',
        'es-NZ',
        'EN',
        'de',
        'klingon',
        '{"a":1}',
        '\u0000',
      ]) {
        expect(isSupportedLocale(LocalePreference.normalise(raw)), isTrue,
            reason: 'normalise($raw) left the registry');
      }
    });
  });

  group('load', () {
    test('defaults to English when nothing is stored', () async {
      expect(await LocalePreference.load(), 'en');
    });

    test('never returns a language the registry does not publish', () async {
      expect(isSupportedLocale(await LocalePreference.load()), isTrue);
    });
  });

  group('save and clear without storage', () {
    test('a refused save is reported, not thrown', () async {
      expect(await LocalePreference.save('es'), isFalse);
    });

    test('the language is unchanged after a refused save', () async {
      await LocalePreference.save('es');
      expect(await LocalePreference.load(), 'en');
    });

    test('saving the default language is safe', () async {
      expect(await LocalePreference.save('en'), isFalse);
    });

    test('saving an unpublished language is safe', () async {
      expect(await LocalePreference.save('klingon'), isFalse);
    });

    test('clearing is safe when storage is unavailable', () async {
      expect(await LocalePreference.clear(), isFalse);
    });
  });

  group('storage key', () {
    test('is namespaced and stable', () {
      expect(LocalePreference.storageKey, 'trillionai-locale');
    });

    test('does not collide with the appearance preference', () {
      // Sharing a key would make choosing Spanish flip the theme.
      expect(LocalePreference.storageKey, isNot('trillionai-theme'));
      expect(LocalePreference.storageKey, contains('locale'));
    });

    test('the default code matches the registry default', () {
      expect(LocalePreference.defaultCode, defaultLocaleCode);
    });
  });
}
