// Translation parity tests for the Spanish locale.
//
// These tests exist to stop the Spanish copy drifting away from the catalogue.
// They read the canonical `platform/flagship/catalogue.json` rather than a
// duplicated list, so adding or removing a product fails here until the
// translation is updated too.

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/es_content.dart';
import 'package:trillionai_flagship/i18n/es_strings.dart';

/// The catalogue sits one directory above the Flutter app.
Map<String, dynamic> _loadCatalogue() {
  final file = File('../catalogue.json');
  if (!file.existsSync()) {
    fail(
      'Cannot find ${file.absolute.path}. These parity tests must run from the '
      'Flutter app directory so the canonical catalogue can be read.',
    );
  }
  final decoded = jsonDecode(file.readAsStringSync());
  if (decoded is! Map<String, dynamic>) {
    fail('catalogue.json is not a JSON object.');
  }
  return decoded;
}

List<Map<String, dynamic>> _products(Map<String, dynamic> catalogue) {
  final raw = catalogue['products'];
  if (raw is! List) fail('catalogue.json has no products list.');
  return raw.cast<Map<String, dynamic>>();
}

void main() {
  group('catalogue parity', () {
    test('every catalogue product has Spanish copy', () {
      final products = _products(_loadCatalogue());
      expect(products, isNotEmpty);

      final missing = <String>[];
      for (final product in products) {
        final slug = product['slug'] as String?;
        if (slug == null) fail('A catalogue product has no slug.');
        if (!esProducts.containsKey(slug)) missing.add(slug);
      }

      expect(
        missing,
        isEmpty,
        reason: 'Spanish copy is missing for: ${missing.join(', ')}',
      );
    });

    test('Spanish copy has no products the catalogue does not list', () {
      final slugs = _products(_loadCatalogue())
          .map((product) => product['slug'] as String)
          .toSet();

      final extra = esProducts.keys.where((slug) => !slugs.contains(slug)).toList();
      expect(extra, isEmpty, reason: 'Spanish copy exists for unknown slugs: $extra');
    });

    test('the catalogue still holds exactly nine products', () {
      expect(_products(_loadCatalogue()), hasLength(9));
    });

    test('stage counts match the catalogue: seven in development, two planned', () {
      final products = _products(_loadCatalogue());
      final stages = <String, int>{};
      for (final product in products) {
        final stage = product['stage'] as String? ?? 'unknown';
        stages[stage] = (stages[stage] ?? 0) + 1;
      }

      expect(stages['in_development'], 7);
      expect(stages['planned'], 2);

      // The two planned products are named explicitly so a silent stage change
      // in the catalogue is caught here, not just counted.
      final planned = products
          .where((product) => product['stage'] == 'planned')
          .map((product) => product['slug'] as String)
          .toSet();
      expect(planned, <String>{'engine', 'education'});
    });

    test('both availability states have Spanish wording', () {
      expect(esStatus['inDevelopment'], isNotEmpty);
      expect(esStatus['planned'], isNotEmpty);
      expect(esStatus['inDevelopmentNote'], isNotEmpty);
      expect(esStatus['plannedNote'], isNotEmpty);
    });
  });

  group('product copy', () {
    test('no product field is empty', () {
      esProducts.forEach((slug, copy) {
        expect(copy.tagline.trim(), isNotEmpty, reason: '$slug tagline');
        expect(copy.summary.trim(), isNotEmpty, reason: '$slug summary');
        expect(copy.useCase.trim(), isNotEmpty, reason: '$slug use case');
        expect(copy.benefit.trim(), isNotEmpty, reason: '$slug benefit');
        expect(copy.capabilities, hasLength(3), reason: '$slug capabilities');
        for (final capability in copy.capabilities) {
          expect(capability.trim(), isNotEmpty, reason: '$slug capability');
        }
      });
    });

    test('product names are not translated inside the copy', () {
      // Brand names stay as they are. If a translator ever localises
      // "AppForge" the product would be unrecognisable against the catalogue.
      expect(esProducts['appforge']!.summary, isNot(contains('AppForge')));
      expect(esProducts['security']!.summary, isNot(contains('TrillionOS')));
    });
  });

  group('services, industries, concepts and FAQs', () {
    test('all eight services are present and complete', () {
      expect(esServices, hasLength(8));
      esServices.forEach((slug, copy) {
        expect(copy.title.trim(), isNotEmpty, reason: '$slug title');
        expect(copy.summary.trim(), isNotEmpty, reason: '$slug summary');
        expect(copy.includes, hasLength(3), reason: '$slug includes');
        expect(copy.moves, hasLength(3), reason: '$slug moves');
      });
    });

    test('nineteen industries are listed', () {
      expect(esIndustries, hasLength(19));
      for (final industry in esIndustries) {
        expect(industry.name.trim(), isNotEmpty);
        expect(industry.line.trim(), isNotEmpty);
      }
    });

    test('six design concepts are listed', () {
      expect(esConcepts, hasLength(6));
      for (final concept in esConcepts) {
        expect(concept.title.trim(), isNotEmpty);
        expect(concept.caption.trim(), isNotEmpty);
      }
    });

    test('five FAQs are listed with answers', () {
      expect(esFaqs, hasLength(5));
      for (final faq in esFaqs) {
        expect(faq.question.trim(), isNotEmpty);
        expect(faq.answer.trim(), isNotEmpty);
        expect(faq.question.endsWith('?') || faq.question.endsWith('¿'), isTrue,
            reason: 'FAQ questions should be questions: ${faq.question}');
      }
    });
  });

  group('interface strings', () {
    test('navigation covers the nine public destinations', () {
      expect(
        esNavLabels.keys.toSet(),
        <String>{
          'ecosystem',
          'products',
          'services',
          'solutions',
          'industries',
          'portfolio',
          'about',
          'faq',
          'contact',
        },
      );
    });

    test('no interface string is empty', () {
      final maps = <String, Map<String, String>>{
        'nav': esNavLabels,
        'titles': esPageTitles,
        'intros': esPageIntros,
        'headings': esHeadings,
        'actions': esActions,
        'status': esStatus,
        'enquiry': esEnquiry,
        'a11y': esA11y,
      };

      maps.forEach((name, map) {
        expect(map, isNotEmpty, reason: '$name is empty');
        map.forEach((key, value) {
          expect(value.trim(), isNotEmpty, reason: '$name.$key is empty');
        });
      });
    });

    test('accessibility labels are translated, not left in English', () {
      expect(esA11y['skipToContent'], isNot('Skip to content'));
      expect(esA11y['openMenu'], isNot('Open menu'));
      expect(esA11y['switchToDark'], isNot('Switch to dark appearance'));
      expect(esA11y['mainNavigation'], isNot('Main navigation'));
    });

    test('enquiry validation messages are translated', () {
      expect(esEnquiry['errEmail'], isNot('Enter a valid email address.'));
      expect(esEnquiry['errConsent'], isNotEmpty);
      expect(esEnquiry['success'], isNotEmpty);
      expect(esEnquiry['failed'], isNotEmpty);
    });

    test('the consent and marketing strings stay distinct', () {
      // Separate consent is a legal requirement, not a wording preference.
      expect(esEnquiry['consent'], isNot(esEnquiry['marketing']));
    });
  });

  group('count wording', () {
    test('singular, plural and exhausted forms', () {
      expect(esCharactersRemaining(1), 'queda 1 carácter');
      expect(esCharactersRemaining(2), 'quedan 2 caracteres');
      expect(esCharactersRemaining(250), 'quedan 250 caracteres');
      expect(esCharactersRemaining(0), 'quedan 0 caracteres');
    });
  });
}
