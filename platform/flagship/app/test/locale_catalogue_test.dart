// Catalogue-level Spanish coverage tests.
//
// `locale_content_test.dart` checks the Spanish copy against
// `platform/flagship/catalogue.json`. This file checks the other join: the one
// the widgets actually use, `SiteStrings` over `content.dart`. A product can be
// in the catalogue and still be unreachable in Spanish if the lookup layer does
// not resolve it, and that is the failure this file exists to catch.
//
// Nothing here asserts that Spanish coverage equals English coverage. It does
// not: the Spanish product copy carries three capabilities where English
// carries five. These tests assert the honest invariants instead — every
// product and service resolves, identifiers survive translation, and no
// translation invents availability, a price or a date.

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart' as site;
import 'package:trillionai_flagship/i18n/es_content.dart';
import 'package:trillionai_flagship/i18n/strings.dart';

/// The Spanish lookup the widgets use.
final SiteStrings es = SiteStrings.forLocale('es');

/// English, and a locale this build has no copy for. Both must fall back.
final SiteStrings en = SiteStrings.forLocale('en');
final SiteStrings unsupported = SiteStrings.forLocale('fr');

/// Every string the Spanish content module holds, for the honesty sweeps.
Iterable<String> _allSpanishStrings() sync* {
  for (final EsProductCopy copy in esProducts.values) {
    yield copy.tagline;
    yield copy.summary;
    yield copy.useCase;
    yield copy.benefit;
    yield* copy.capabilities;
  }
  for (final EsServiceCopy copy in esServices.values) {
    yield copy.title;
    yield copy.summary;
    yield* copy.includes;
    yield* copy.moves;
  }
  for (final EsIndustryCopy industry in esIndustries) {
    yield industry.name;
    yield industry.line;
  }
  for (final EsConceptCopy concept in esConcepts) {
    yield concept.title;
    yield concept.caption;
  }
  for (final EsFaqCopy faq in esFaqs) {
    yield faq.question;
    yield faq.answer;
  }
}

void main() {
  group('every product resolves in Spanish', () {
    test('the lookup returns copy for all nine catalogue products', () {
      expect(site.products, hasLength(9));

      final missing = <String>[];
      for (final site.Product product in site.products) {
        if (es.product(product.slug) == null) missing.add(product.slug);
      }

      expect(
        missing,
        isEmpty,
        reason: 'no Spanish copy for: ${missing.join(', ')}',
      );
    });

    test('English and unsupported locales fall back rather than half-translate',
        () {
      for (final site.Product product in site.products) {
        expect(en.product(product.slug), isNull, reason: product.slug);
        expect(unsupported.product(product.slug), isNull, reason: product.slug);
      }
    });

    test('no Spanish copy exists for a slug the site cannot route', () {
      for (final String slug in esProducts.keys) {
        expect(
          site.productBySlug(slug),
          isNotNull,
          reason: '$slug has Spanish copy but no product page',
        );
      }
    });

    test('every field carries real text', () {
      esProducts.forEach((String slug, EsProductCopy copy) {
        expect(copy.tagline.trim(), isNotEmpty, reason: '$slug tagline');
        expect(copy.summary.trim(), isNotEmpty, reason: '$slug summary');
        expect(copy.useCase.trim(), isNotEmpty, reason: '$slug use case');
        expect(copy.benefit.trim(), isNotEmpty, reason: '$slug benefit');
        expect(copy.capabilities, isNotEmpty, reason: '$slug capabilities');
        for (final String line in copy.capabilities) {
          expect(line.trim(), isNotEmpty, reason: '$slug capability');
        }
      });
    });

    test('a translation never claims more capability than English does', () {
      for (final site.Product product in site.products) {
        final EsProductCopy copy = esProducts[product.slug]!;
        expect(
          copy.capabilities.length,
          lessThanOrEqualTo(product.capabilities.length),
          reason: '${product.slug} lists more capabilities in Spanish than in '
              'English, which means one was invented',
        );
      }
    });

    test('no product summary is still the English text', () {
      for (final site.Product product in site.products) {
        expect(
          esProducts[product.slug]!.summary,
          isNot(product.summary),
          reason: '${product.slug} summary was never translated',
        );
      }
    });
  });

  group('every service resolves in Spanish', () {
    test('the lookup returns copy for all eight services', () {
      expect(site.services, hasLength(8));

      final missing = <String>[];
      for (final site.Service service in site.services) {
        if (es.service(service.slug) == null) missing.add(service.slug);
      }

      expect(
        missing,
        isEmpty,
        reason: 'no Spanish copy for: ${missing.join(', ')}',
      );
    });

    test('no Spanish service copy exists for a slug the site cannot route', () {
      for (final String slug in esServices.keys) {
        expect(
          site.serviceBySlug(slug),
          isNotNull,
          reason: '$slug has Spanish copy but no service page',
        );
      }
    });

    test('every field carries real text', () {
      esServices.forEach((String slug, EsServiceCopy copy) {
        expect(copy.title.trim(), isNotEmpty, reason: '$slug title');
        expect(copy.summary.trim(), isNotEmpty, reason: '$slug summary');
        expect(copy.includes, isNotEmpty, reason: '$slug includes');
        expect(copy.moves, isNotEmpty, reason: '$slug moves');
        for (final String line in <String>[...copy.includes, ...copy.moves]) {
          expect(line.trim(), isNotEmpty, reason: '$slug line');
        }
      });
    });

    test('each service title is actually translated', () {
      for (final site.Service service in site.services) {
        expect(
          esServices[service.slug]!.title,
          isNot(service.name),
          reason: '${service.slug} title is still the English name',
        );
      }
    });

    test('no service summary is still the English text', () {
      for (final site.Service service in site.services) {
        expect(
          esServices[service.slug]!.summary,
          isNot(service.summary),
          reason: '${service.slug} summary was never translated',
        );
      }
    });
  });

  group('identifiers survive translation', () {
    test('the brand name appears in each Spanish use case', () {
      // The brand token is the last word of the English name: "AppForge" from
      // "AppForge", "Manager" from "TrillionAI Manager". A translator who
      // localised it would make the Spanish page disagree with the catalogue,
      // the navigation and every other surface that names the product.
      for (final site.Product product in site.products) {
        final String brand = product.name.split(' ').last;
        expect(
          esProducts[product.slug]!.useCase,
          contains(brand),
          reason: '${product.slug} use case lost the name "$brand"',
        );
      }
    });

    test('slugs are the join key and are never translated', () {
      expect(
        esProducts.keys.toSet(),
        site.products.map((site.Product p) => p.slug).toSet(),
      );
      expect(
        esServices.keys.toSet(),
        site.services.map((site.Service s) => s.slug).toSet(),
      );
    });
  });

  group('availability is never changed by a translation', () {
    test('the stage label cannot drift from the machine state', () {
      // `Product` carries both so the label can never disagree with the state.
      for (final site.Product product in site.products) {
        final String expected;
        if (product.stage == 'in_development') {
          expected = 'In development';
        } else if (product.stage == 'planned') {
          expected = 'Planned';
        } else {
          fail('${product.slug} has an unknown stage "${product.stage}"');
        }
        expect(product.stageLabel, expected, reason: product.slug);
      }
    });

    test('seven in development and two planned', () {
      expect(
        site.products.where((site.Product p) => p.stage == 'in_development'),
        hasLength(7),
      );
      expect(
        site.products.where((site.Product p) => p.stage == 'planned'),
        hasLength(2),
      );
    });

    test('a planned product is not described as in development', () {
      // The Spanish copy type has no stage field, so it cannot override the
      // state above. What it can do is contradict it in prose.
      for (final site.Product product
          in site.products.where((site.Product p) => p.stage == 'planned')) {
        expect(
          esProducts[product.slug]!.summary.toLowerCase(),
          isNot(contains('en desarrollo')),
          reason: '${product.slug} is planned but the Spanish says in '
              'development',
        );
      }
    });

    test('an in-development product is not described as planned', () {
      for (final site.Product product in site.products
          .where((site.Product p) => p.stage == 'in_development')) {
        expect(
          esProducts[product.slug]!.summary.toLowerCase(),
          isNot(contains('planificado')),
          reason: '${product.slug} is in development but the Spanish says '
              'planned',
        );
      }
    });
  });

  group('no translation invents a claim', () {
    test('no price appears anywhere in the Spanish copy', () {
      final symbolPrice = RegExp(r'[$€£]\s?\d');
      final wordPrice = RegExp(
        r'\b\d+\s*(euros?|dólares?|pesos?)\b',
        caseSensitive: false,
      );
      for (final String line in _allSpanishStrings()) {
        expect(symbolPrice.hasMatch(line), isFalse,
            reason: 'a price appeared in: $line');
        expect(wordPrice.hasMatch(line), isFalse,
            reason: 'a price appeared in: $line');
      }
    });

    test('no release date or year is claimed', () {
      final year = RegExp(r'\b(19|20)\d\d\b');
      for (final String line in _allSpanishStrings()) {
        expect(year.hasMatch(line), isFalse,
            reason: 'a date appeared in: $line');
      }
    });

    test('no Spanish string claims a product is available now', () {
      const claims = <String>[
        'disponible ahora',
        'ya disponible',
        'comprar ahora',
        'suscribirse',
        'en vivo',
      ];
      for (final String line in _allSpanishStrings()) {
        final String lower = line.toLowerCase();
        for (final String claim in claims) {
          expect(lower.contains(claim), isFalse,
              reason: 'the copy claims "$claim": $line');
        }
      }
    });

    test('the Spanish FAQ still says nothing is for sale', () {
      final String answer = esFaqs.first.answer.toLowerCase();
      expect(answer, contains('nada está a la venta'));
      expect(answer, contains('ninguna fecha de lanzamiento'));
    });
  });

  group('English fallback', () {
    test('an unsupported locale renders English rather than blanks', () {
      expect(es.isTranslated, isTrue);
      expect(en.isTranslated, isFalse);
      expect(unsupported.isTranslated, isFalse);
    });

    test('a missing key falls back to the English string', () {
      // The lookup takes the English text as an argument, so a key the Spanish
      // module has not translated degrades to English instead of a blank or a
      // key name.
      expect(es.nav('products', 'Products'), isNot('Products'));
      expect(es.nav('aKeyThatDoesNotExist', 'Products'), 'Products');
      expect(unsupported.nav('products', 'Products'), 'Products');
    });

    test('content lists are null for a locale that has none', () {
      expect(es.industries, isNotNull);
      expect(es.concepts, isNotNull);
      expect(es.faqs, isNotNull);
      expect(en.industries, isNull);
      expect(en.concepts, isNull);
      expect(en.faqs, isNull);
      expect(unsupported.industries, isNull);
    });
  });
}
