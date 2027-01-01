// Tests for the lookup layer.
//
// The important behaviour here is the fallback: a missing translation must
// produce the English string, never a blank, a key name, or an exception.

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/strings.dart';

void main() {
  group('locale resolution', () {
    test('a supported code is honoured', () {
      expect(SiteStrings.forLocale('es').localeCode, 'es');
      expect(SiteStrings.forLocale('en').localeCode, 'en');
    });

    test('an unsupported code falls back to English', () {
      expect(SiteStrings.forLocale('zz').localeCode, 'en');
      expect(SiteStrings.forLocale('').localeCode, 'en');
      expect(SiteStrings.forLocale(null).localeCode, 'en');
    });

    test('only Spanish reports itself as translated', () {
      expect(const SiteStrings('es').isTranslated, isTrue);
      expect(const SiteStrings('en').isTranslated, isFalse);
    });

    test('the language name is the language\'s own name', () {
      expect(const SiteStrings('es').languageName, 'Español');
      expect(const SiteStrings('en').languageName, 'English');
    });
  });

  group('English passes through untouched', () {
    const english = SiteStrings('en');

    test('navigation returns the English argument', () {
      expect(english.nav('products', 'Products'), 'Products');
      expect(english.nav('contact', 'Contact'), 'Contact');
    });

    test('accessibility labels return the English argument', () {
      expect(english.a11y('openMenu', 'Open menu'), 'Open menu');
    });

    test('content lookups return null so the caller keeps its English copy', () {
      expect(english.product('appforge'), isNull);
      expect(english.service('website-development'), isNull);
      expect(english.industries, isNull);
      expect(english.concepts, isNull);
      expect(english.faqs, isNull);
    });
  });

  group('Spanish resolves', () {
    const spanish = SiteStrings('es');

    test('navigation is translated', () {
      expect(spanish.nav('products', 'Products'), 'Productos');
      expect(spanish.nav('contact', 'Contact'), 'Contacto');
    });

    test('accessibility labels are translated', () {
      expect(spanish.a11y('openMenu', 'Open menu'), 'Abrir menú');
    });

    test('content is available', () {
      expect(spanish.product('appforge'), isNotNull);
      expect(spanish.service('website-development'), isNotNull);
      expect(spanish.industries, hasLength(19));
      expect(spanish.concepts, hasLength(6));
      expect(spanish.faqs, hasLength(5));
    });
  });

  group('missing keys degrade to English', () {
    const spanish = SiteStrings('es');

    test('an unknown navigation key returns the English argument', () {
      expect(spanish.nav('not-a-real-key', 'Fallback'), 'Fallback');
    });

    test('an unknown accessibility key returns the English argument', () {
      expect(spanish.a11y('not-a-real-key', 'Fallback'), 'Fallback');
    });

    test('an unknown product slug returns null, not an empty object', () {
      expect(spanish.product('not-a-real-product'), isNull);
    });
  });

  group('count wording follows the locale', () {
    test('English is passed through', () {
      expect(const SiteStrings('en').charactersRemaining(250, '250 characters remaining'),
          '250 characters remaining');
    });

    test('Spanish uses its own singular and plural', () {
      expect(const SiteStrings('es').charactersRemaining(1, '1 character remaining'),
          'queda 1 carácter');
      expect(const SiteStrings('es').charactersRemaining(250, '250 characters remaining'),
          'quedan 250 caracteres');
    });
  });
}
