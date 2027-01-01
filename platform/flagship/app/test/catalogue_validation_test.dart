// Tests for the catalogue validator.
//
// `validateCatalogue` is the gate between `/api/v1/catalogue` and the app: the
// home page reads `acceptingEnquiries` from it and the enquiry dialog is only
// offered when the catalogue is valid. It must accept exactly what
// `platform/flagship/server/api.ts` sends for the nine products in
// `content.dart`, and throw `FormatException` for anything else.

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/catalogue_validation.dart';
import 'package:trillionai_flagship/content.dart';

/// The product rows the server lists, built from the nine products in
/// `content.dart`. A fresh list every call so one test cannot affect another.
List<Map<String, dynamic>> _products() => <Map<String, dynamic>>[
      for (final Product p in products)
        <String, dynamic>{
          'slug': p.slug,
          'name': p.name,
          'tagline': p.tagline,
          'stage': p.stage,
        },
    ];

/// The listing `platform/flagship/server/api.ts` builds for `/api/v1/catalogue`.
Map<String, dynamic> _listing() => <String, dynamic>{
      'version': 1,
      'acceptingEnquiries': true,
      'checkout': false,
      'products': <dynamic>[..._products()],
      'enquirySubjects': <String>[
        for (final Product p in products) p.slug,
        for (final service in services) service.enquirySubject,
        'not-sure',
      ],
    };

/// The product in [data] whose slug is [slug].
Map<String, dynamic> _product(Map<String, dynamic> data, String slug) {
  final List<dynamic> list = data['products'] as List<dynamic>;
  return list.cast<Map<String, dynamic>>().firstWhere(
        (Map<String, dynamic> p) => p['slug'] == slug,
      );
}

void main() {
  group('validateCatalogue accepts the catalogue the server sends', () {
    test('the listing built from the nine products in content.dart', () {
      final Map<String, dynamic> data = _listing();
      final Map<String, dynamic> result = validateCatalogue(data);
      expect(identical(result, data), isTrue);
      expect(result['version'], 1);
      expect(result['products'], hasLength(9));
    });

    test('and leaves the data unmodified', () {
      final Map<String, dynamic> data = _listing();
      final String before = jsonEncode(data);
      validateCatalogue(data);
      expect(jsonEncode(data), before);
    });

    test('with acceptingEnquiries false', () {
      final Map<String, dynamic> data = _listing()
        ..['acceptingEnquiries'] = false;
      final Map<String, dynamic> result = validateCatalogue(data);
      expect(result['acceptingEnquiries'], isFalse);
    });

    test('with the products in any order', () {
      final Map<String, dynamic> data = _listing();
      final List<dynamic> list = data['products'] as List<dynamic>;
      data['products'] = list.reversed.toList();
      final Map<String, dynamic> result = validateCatalogue(data);
      expect(identical(result, data), isTrue);
      expect(result['products'], hasLength(9));
    });

    test('with extra fields preserved', () {
      final Map<String, dynamic> data = _listing();
      _product(data, 'appforge')['extra'] = 'kept';
      final Map<String, dynamic> result = validateCatalogue(data);
      final List<dynamic> listed = result['products'] as List<dynamic>;
      expect(
        listed.first as Map<String, dynamic>,
        containsPair('extra', 'kept'),
      );
      expect(result['enquirySubjects'], contains('not-sure'));
    });

    test('the canonical catalogue.json as the server lists it', () {
      final File file = File('../catalogue.json');
      expect(file.existsSync(), isTrue,
          reason: 'expected the canonical catalogue at ${file.absolute.path}');
      final dynamic decoded = jsonDecode(file.readAsStringSync());
      final List<dynamic> rows = decoded is Map<String, dynamic>
          ? decoded['products'] as List<dynamic>
          : decoded as List<dynamic>;
      final List<Map<String, dynamic>> listed = <Map<String, dynamic>>[
        for (final dynamic row in rows)
          if (row is Map)
            <String, dynamic>{
              'slug': row['slug'] as String,
              'name': row['name'] as String,
              'tagline': row['tagline'] as String,
              'stage': row['stage'] as String,
            }
          else
            <String, dynamic>{
              'slug': (row as List<dynamic>)[0] as String,
              'name': row[1] as String,
              'tagline': row[2] as String,
              'stage': row[3] as String,
            },
      ];
      final Map<String, dynamic> data = _listing()
        ..['products'] = listed;
      final Map<String, dynamic> result = validateCatalogue(data);
      expect(result['products'], hasLength(9));
    });

    test('every product in content.dart uses a supported stage', () {
      expect(supportedCatalogueStages, <String>{'planned', 'in_development'});
      for (final Product p in products) {
        expect(supportedCatalogueStages.contains(p.stage), isTrue,
            reason: p.slug);
      }
    });
  });

  group('validateCatalogue rejects a catalogue that is not an object', () {
    const List<Object?> inputs = <Object?>[
      null,
      'catalogue',
      1,
      1.5,
      true,
      <Object?>[],
      <Object?>['appforge'],
    ];
    for (final Object? input in inputs) {
      test('$input', () {
        expect(() => validateCatalogue(input), throwsFormatException);
      });
    }

    test('a map with non-string keys', () {
      expect(
        () => validateCatalogue(<Object?, Object?>{1: 'one'}),
        throwsFormatException,
      );
    });
  });

  test('a product cannot stand in for a missing service subject', () {
    final data = _listing();
    final subjects = data['enquirySubjects'] as List<String>;
    subjects.remove('service-marketing');
    expect(() => validateCatalogue(data), throwsFormatException);
    subjects.add('marketing');
    expect(() => validateCatalogue(data), throwsFormatException);
  });

  group('validateCatalogue rejects a bad version', () {
    test('a missing version', () {
      final Map<String, dynamic> data = _listing()..remove('version');
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    const List<Object?> badVersions = <Object?>[
      0,
      2,
      -1,
      '1',
      1.0,
      true,
      null,
      <String>[],
    ];
    for (final Object? version in badVersions) {
      test('version $version', () {
        final Map<String, dynamic> data = _listing()..['version'] = version;
        expect(() => validateCatalogue(data), throwsFormatException);
      });
    }
  });

  group('validateCatalogue rejects a bad checkout flag', () {
    test('a missing checkout flag', () {
      final Map<String, dynamic> data = _listing()..remove('checkout');
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    const List<Object?> badCheckout = <Object?>[
      true,
      'false',
      0,
      null,
      <String>[],
    ];
    for (final Object? checkout in badCheckout) {
      test('checkout $checkout', () {
        final Map<String, dynamic> data = _listing()..['checkout'] = checkout;
        expect(() => validateCatalogue(data), throwsFormatException);
      });
    }
  });

  group('validateCatalogue rejects a bad acceptingEnquiries flag', () {
    test('a missing acceptingEnquiries flag', () {
      final Map<String, dynamic> data = _listing()
        ..remove('acceptingEnquiries');
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    const List<Object?> badAccepting = <Object?>[
      'true',
      'false',
      1,
      0,
      null,
      <String>[],
    ];
    for (final Object? accepting in badAccepting) {
      test('acceptingEnquiries $accepting', () {
        final Map<String, dynamic> data = _listing()
          ..['acceptingEnquiries'] = accepting;
        expect(() => validateCatalogue(data), throwsFormatException);
      });
    }
  });

  group('validateCatalogue rejects a bad product list', () {
    test('a missing product list', () {
      final Map<String, dynamic> data = _listing()..remove('products');
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('products that are not a list', () {
      final Map<String, dynamic> data = _listing()..['products'] = 'none';
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('an empty product list', () {
      final Map<String, dynamic> data = _listing()..['products'] = <Object?>[];
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('only eight products', () {
      final Map<String, dynamic> data = _listing();
      (data['products'] as List<dynamic>).removeLast();
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('ten products', () {
      final Map<String, dynamic> data = _listing();
      final List<dynamic> list = data['products'] as List<dynamic>;
      list.add(<String, dynamic>{...(list.first as Map<String, dynamic>)});
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('a product that is a string', () {
      final Map<String, dynamic> data = _listing();
      (data['products'] as List<dynamic>)[0] = 'appforge';
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('a product that is a list', () {
      final Map<String, dynamic> data = _listing();
      (data['products'] as List<dynamic>)[0] = <Object?>['appforge'];
      expect(() => validateCatalogue(data), throwsFormatException);
    });
  });

  group('validateCatalogue rejects a malformed product', () {
    const List<String> fields = <String>['slug', 'name', 'tagline', 'stage'];
    for (final String field in fields) {
      test('missing $field', () {
        final Map<String, dynamic> data = _listing();
        _product(data, 'appforge').remove(field);
        expect(() => validateCatalogue(data), throwsFormatException);
      });
    }

    const Map<String, Object?> wrongTypes = <String, Object?>{
      'number': 1,
      'boolean': true,
      'list': <Object?>[],
      'object': <String, Object?>{},
      'null': null,
    };
    for (final MapEntry<String, Object?> entry in wrongTypes.entries) {
      for (final String field in fields) {
        test('$field is a ${entry.key}', () {
          final Map<String, dynamic> data = _listing();
          _product(data, 'appforge')[field] = entry.value;
          expect(() => validateCatalogue(data), throwsFormatException);
        });
      }
    }

    const Map<String, String> blank = <String, String>{
      'empty': '',
      'space': ' ',
      'spaces': '   ',
      'newline': '\n',
    };
    for (final String field in <String>['name', 'tagline']) {
      for (final MapEntry<String, String> entry in blank.entries) {
        test('$field is ${entry.key}', () {
          final Map<String, dynamic> data = _listing();
          _product(data, 'appforge')[field] = entry.value;
          expect(() => validateCatalogue(data), throwsFormatException);
        });
      }
    }
  });

  group('validateCatalogue rejects an unknown or duplicate slug', () {
    const List<Object?> badSlugs = <Object?>[
      '',
      'AppForge',
      'app-forge',
      'appforge ',
      'identity',
      'not-sure',
      'website-development',
    ];
    for (final Object? slug in badSlugs) {
      test('slug "$slug"', () {
        final Map<String, dynamic> data = _listing();
        _product(data, 'appforge')['slug'] = slug;
        expect(() => validateCatalogue(data), throwsFormatException);
      });
    }

    test('a duplicate slug', () {
      final Map<String, dynamic> data = _listing();
      final List<dynamic> list = data['products'] as List<dynamic>;
      list[8] = <String, dynamic>{...(list[0] as Map<String, dynamic>)};
      expect(() => validateCatalogue(data), throwsFormatException);
    });
  });

  group('validateCatalogue rejects an unsupported or mismatched stage', () {
    const List<Object?> badStages = <Object?>[
      '',
      'live',
      'beta',
      'released',
      'available',
      'IN_DEVELOPMENT',
      'Planned',
      'planned ',
      'in-development',
      'in development',
    ];
    for (final Object? stage in badStages) {
      test('stage "$stage"', () {
        final Map<String, dynamic> data = _listing();
        _product(data, 'appforge')['stage'] = stage;
        expect(() => validateCatalogue(data), throwsFormatException);
      });
    }

    test('a stage that disagrees with content.dart', () {
      final Map<String, dynamic> data = _listing();
      _product(data, 'appforge')['stage'] = 'planned';
      expect(() => validateCatalogue(data), throwsFormatException);
    });

    test('the planned products marked in development', () {
      for (final String slug in <String>['trillionengine', 'education']) {
        final Map<String, dynamic> data = _listing();
        _product(data, slug)['stage'] = 'in_development';
        expect(() => validateCatalogue(data), throwsFormatException,
            reason: slug);
      }
    });

    test('two products with their stages swapped', () {
      final Map<String, dynamic> data = _listing();
      _product(data, 'appforge')['stage'] = 'planned';
      _product(data, 'trillionengine')['stage'] = 'in_development';
      expect(() => validateCatalogue(data), throwsFormatException);
    });
  });
}
