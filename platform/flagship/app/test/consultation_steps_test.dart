// Tests for the consultation planning steps.
//
// `consultationSteps` produces the three planning steps shown once a visitor
// has picked a service and said where they are. It must cover every service
// the site publishes, all three stages, both languages, vary by service and by
// stage, stay short enough to read on a phone, never make a price, booking or
// readiness claim, and refuse anything it does not recognise.

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/consultation_steps.dart';
import 'package:trillionai_flagship/content.dart';

/// The two languages the app ships.
const List<bool> _languages = <bool>[false, true];

/// A readable label for a language flag, used in failure messages.
String _lang(bool spanish) => spanish ? 'es' : 'en';

/// Words a planning step must never use. A step is a planning prompt, so it
/// cannot quote a price, offer a booking, promise a guarantee or suggest
/// anything is ready.
const List<String> _forbidden = <String>[
  // English
  'price',
  'pricing',
  'cost',
  'costs',
  'book',
  'booking',
  'reserve',
  'available',
  'availability',
  'ready',
  'guarantee',
  'guaranteed',
  'launch date',
  'release date',
  'free',
  // Spanish
  'precio',
  'precios',
  'coste',
  'cuesta',
  'reservar',
  'reserva',
  'disponible',
  'disponibilidad',
  'listo',
  'garantía',
  'garantia',
  'fecha de lanzamiento',
  'gratis',
  // Currency
  '\$',
  '€',
  '£',
  'nzd',
];

void main() {
  final List<String> slugs = <String>[
    for (final Service service in services) service.slug,
  ];

  group('covers every service, stage and language', () {
    for (final String slug in slugs) {
      for (final String stage in consultationStages) {
        for (final bool spanish in _languages) {
          test('$slug / $stage / ${_lang(spanish)}', () {
            final List<String> steps = consultationSteps(slug, stage, spanish);

            expect(steps, hasLength(3));
            for (final String step in steps) {
              expect(step.trim(), step, reason: 'no stray whitespace');
              expect(step, isNotEmpty);
              expect(step.endsWith('.'), isTrue, reason: 'reads as a sentence');
              expect(step[0], step[0].toUpperCase(), reason: 'starts with a capital');
              expect(step.contains('{'), isFalse, reason: 'no unfilled placeholder');
              expect(step.contains('}'), isFalse, reason: 'no unfilled placeholder');
              expect(step.contains('  '), isFalse, reason: 'no double space');
            }
          });
        }
      }
    }
  });

  group('stays short enough to read on a phone', () {
    for (final String slug in slugs) {
      for (final String stage in consultationStages) {
        for (final bool spanish in _languages) {
          test('$slug / $stage / ${_lang(spanish)} is under 700 characters', () {
            final List<String> steps = consultationSteps(slug, stage, spanish);
            final int total = steps.fold<int>(0, (int sum, String s) => sum + s.length);
            expect(total, lessThanOrEqualTo(700));
            for (final String step in steps) {
              expect(step.length, lessThanOrEqualTo(240));
            }
          });
        }
      }
    }
  });

  group('matches the services the site publishes', () {
    test('every slug in content.dart is covered, and nothing else', () {
      expect(consultationServiceSlugs, slugs);
      expect(consultationServiceSlugs.toSet(), hasLength(8));
    });

    test('the stages are idea, existing and launch', () {
      expect(consultationStages, <String>['idea', 'existing', 'launch']);
    });
  });

  group('varies by service', () {
    for (final String stage in consultationStages) {
      for (final bool spanish in _languages) {
        test('$stage / ${_lang(spanish)}: all eight services read differently', () {
          final Map<String, List<String>> plans = <String, List<String>>{
            for (final String slug in slugs)
              slug: consultationSteps(slug, stage, spanish),
          };

          // No two services produce the same plan.
          final Set<String> joined = <String>{
            for (final List<String> plan in plans.values) plan.join(' '),
          };
          expect(joined, hasLength(slugs.length));

          // No single step is shared between two services.
          final Map<String, String> owner = <String, String>{};
          for (final MapEntry<String, List<String>> entry in plans.entries) {
            for (final String step in entry.value) {
              expect(
                owner.containsKey(step),
                isFalse,
                reason: '"$step" is used by both ${owner[step]} and ${entry.key}',
              );
              owner[step] = entry.key;
            }
          }
        });
      }
    }
  });

  group('varies by stage', () {
    for (final String slug in slugs) {
      for (final bool spanish in _languages) {
        test('$slug / ${_lang(spanish)}: idea, existing and launch differ', () {
          final List<List<String>> plans = <List<String>>[
            for (final String stage in consultationStages)
              consultationSteps(slug, stage, spanish),
          ];

          final Set<String> joined = <String>{
            for (final List<String> plan in plans) plan.join(' '),
          };
          expect(joined, hasLength(3));

          final Set<String> steps = <String>{
            for (final List<String> plan in plans) ...plan,
          };
          expect(steps, hasLength(9), reason: 'no step is reused across stages');
        });
      }
    }
  });

  group('varies by language', () {
    for (final String slug in slugs) {
      for (final String stage in consultationStages) {
        test('$slug / $stage: English and Spanish differ', () {
          final List<String> en = consultationSteps(slug, stage, false);
          final List<String> es = consultationSteps(slug, stage, true);

          expect(en.join(' '), isNot(es.join(' ')));
          for (final String step in en) {
            expect(es.contains(step), isFalse);
          }
        });
      }
    }
  });

  group('makes no price, booking or readiness claim', () {
    for (final String slug in slugs) {
      for (final String stage in consultationStages) {
        for (final bool spanish in _languages) {
          test('$slug / $stage / ${_lang(spanish)}', () {
            final String text =
                consultationSteps(slug, stage, spanish).join(' ').toLowerCase();
            for (final String word in _forbidden) {
              // Whole words only, so "already" is not read as "ready" and
              // "notebooks" is not read as "book".
              final bool matched = word == '\$' || word == '€' || word == '£'
                  ? text.contains(word)
                  : RegExp('\\b${RegExp.escape(word)}\\b').hasMatch(text);
              expect(
                matched,
                isFalse,
                reason: '"$word" must not appear in a planning step',
              );
            }
            expect(RegExp(r'\d').hasMatch(text), isFalse, reason: 'no figures');
          });
        }
      }
    }
  });

  group('rejects what it does not know', () {
    test('an unknown service slug throws ArgumentError', () {
      for (final String stage in consultationStages) {
        for (final bool spanish in _languages) {
          expect(
            () => consultationSteps('not-a-service', stage, spanish),
            throwsA(isA<ArgumentError>()),
          );
        }
      }
    });

    test('an unknown stage throws ArgumentError', () {
      for (final String slug in slugs) {
        for (final bool spanish in _languages) {
          expect(
            () => consultationSteps(slug, 'someday', spanish),
            throwsA(isA<ArgumentError>()),
          );
        }
      }
    });

    test('empty and wrongly cased input throws ArgumentError', () {
      expect(() => consultationSteps('', 'idea', false), throwsA(isA<ArgumentError>()));
      expect(
        () => consultationSteps('appforge', 'idea', false),
        throwsA(isA<ArgumentError>()),
        reason: 'product slugs are not services',
      );
      expect(
        () => consultationSteps('website-development', 'IDEA', false),
        throwsA(isA<ArgumentError>()),
      );
      expect(
        () => consultationSteps('Website-Development', 'idea', false),
        throwsA(isA<ArgumentError>()),
      );
      expect(
        () => consultationSteps('website-development', '', true),
        throwsA(isA<ArgumentError>()),
      );
    });
  });

  group('is stable and read-only', () {
    test('the same call returns the same steps', () {
      final List<String> first = consultationSteps('marketing', 'launch', false);
      final List<String> second = consultationSteps('marketing', 'launch', false);
      expect(first, second);
    });

    test('the returned list cannot be changed by the caller', () {
      final List<String> steps = consultationSteps('security-review', 'existing', true);
      expect(() => steps.add('extra'), throwsUnsupportedError);
      expect(() => steps[0] = 'changed', throwsUnsupportedError);
    });
  });
}
