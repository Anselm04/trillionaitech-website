// Validates the catalogue the flagship server sends before the app trusts it.
//
// Pure Dart on purpose — no Flutter imports — so the rule can be tested and
// reused without a widget binding. The endpoint is
// `platform/flagship/server/api.ts`, which answers `/api/v1/catalogue` with
//
//     {version: 1, acceptingEnquiries: bool, checkout: false,
//      products: [{slug, name, tagline, stage}], enquirySubjects: [...]}
//
// and refuses to start unless its own catalogue holds exactly nine products
// with unique slugs and a stage of `planned` or `in_development`. This file
// applies the same rules on the client, and additionally checks the nine
// products against `content.dart`, so the app can never show a product the
// canonical catalogue does not list, or a stage the site does not agree with.

import 'content.dart';

/// The only stages a product may carry. `platform/flagship/server/api.ts`
/// rejects anything else at start-up.
const Set<String> supportedCatalogueStages = <String>{
  'planned',
  'in_development',
};

/// Check [decoded] is the catalogue the flagship server sends and return it.
///
/// Throws [FormatException] when:
///
///  * [decoded] is not a JSON object with string keys;
///  * `version` is missing or is not the integer `1`;
///  * `checkout` is anything other than the boolean `false`;
///  * `acceptingEnquiries` is missing or is not a boolean;
///  * `products` is not a list of exactly nine objects;
///  * a product is missing `slug`, `name`, `tagline` or `stage`, or one of
///    them has the wrong type (a blank name or tagline counts as missing);
///  * a slug is unknown to the nine products in `content.dart`, or appears
///    twice;
///  * a stage is not one of [supportedCatalogueStages], or differs from the
///    stage `content.dart` gives that product.
///
/// Valid data is returned unmodified — the same map instance when it already
/// is a `Map<String, dynamic>` — and product order does not matter. Additional
/// fields are preserved untouched.
Map<String, dynamic> validateCatalogue(Object? decoded) {
  if (decoded is! Map) {
    throw const FormatException('Catalogue must be a JSON object');
  }
  for (final Object? key in decoded.keys) {
    if (key is! String) {
      throw const FormatException('Catalogue keys must be strings');
    }
  }
  final Map<String, dynamic> data = decoded is Map<String, dynamic>
      ? decoded
      : Map<String, dynamic>.from(decoded);

  final Object? version = data['version'];
  if (version is! int || version != 1) {
    throw const FormatException('Catalogue version must be 1');
  }

  if (data['checkout'] != false) {
    throw const FormatException('Catalogue must have checkout set to false');
  }

  final Object? accepting = data['acceptingEnquiries'];
  if (accepting is! bool) {
    throw const FormatException('acceptingEnquiries must be a boolean');
  }

  final Object? subjects = data['enquirySubjects'];
  if (subjects is! List ||
      subjects.any((value) => value is! String || value.trim().isEmpty) ||
      subjects.toSet().length != subjects.length ||
      !subjects.contains('not-sure') ||
      products.any((p) => !subjects.contains(p.slug)) ||
      services.any((s) => !subjects.contains(s.enquirySubject))) {
    throw const FormatException('Incomplete enquiry subject list');
  }

  final Object? rawProducts = data['products'];
  if (rawProducts is! List) {
    throw const FormatException('Catalogue products must be a list');
  }

  final Map<String, Product> expected = <String, Product>{
    for (final Product p in products) p.slug: p,
  };
  if (rawProducts.length != expected.length) {
    throw FormatException(
      'Catalogue must list exactly ${expected.length} products',
    );
  }

  final Set<String> seen = <String>{};
  for (final Object? entry in rawProducts) {
    if (entry is! Map) {
      throw const FormatException('Each catalogue product must be an object');
    }

    final Object? slug = entry['slug'];
    if (slug is! String || !expected.containsKey(slug)) {
      throw FormatException('Unknown catalogue product slug: $slug');
    }
    if (!seen.add(slug)) {
      throw FormatException('Duplicate catalogue product slug: $slug');
    }

    final Object? name = entry['name'];
    if (name is! String || name.trim().isEmpty) {
      throw FormatException('Catalogue product $slug is missing a name');
    }

    final Object? tagline = entry['tagline'];
    if (tagline is! String || tagline.trim().isEmpty) {
      throw FormatException('Catalogue product $slug is missing a tagline');
    }

    final Object? stage = entry['stage'];
    if (stage is! String) {
      throw FormatException('Catalogue product $slug is missing a stage');
    }
    if (!supportedCatalogueStages.contains(stage)) {
      throw FormatException('Unsupported catalogue stage for $slug: $stage');
    }
    final String siteStage = expected[slug]!.stage;
    if (stage != siteStage) {
      throw FormatException(
        'Catalogue stage for $slug is $stage, but the site shows $siteStage',
      );
    }
  }

  return data;
}
