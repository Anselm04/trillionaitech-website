// The single lookup the widgets talk to.
//
// Design note: this does NOT own the English copy. English already lives in the
// existing content modules, and duplicating it here would create two sources of
// truth that drift apart. Instead every lookup takes the English string as an
// argument and returns the translation only when one exists:
//
//     Text(strings.nav('products', 'Products'))
//
// That has three useful consequences:
//   * adding a language never requires touching the English source;
//   * a missing key degrades to English rather than to a blank or a key name;
//   * the call site stays readable, so a reviewer can see both languages at once.

import '../topic_content.dart';
import 'es_content.dart';
import 'detail_translations.dart';
import 'es_strings.dart';
import 'landing_translations.dart';
import 'locales.dart';

/// Resolved strings for one locale.
class SiteStrings {
  const SiteStrings(this.localeCode);

  /// Builds from a stored or requested code, falling back to the default.
  ///
  /// An unsupported code is not an error: it means the visitor asked for a
  /// language this build cannot render, so English is the honest answer.
  factory SiteStrings.forLocale(String? code) {
    if (code != null && isSupportedLocale(code)) return SiteStrings(code);
    return SiteStrings(defaultLocaleCode);
  }

  final String localeCode;

  /// True when this locale has its own copy.
  bool get isSpanish => localeCode == 'es';

  /// Existing detail screens use this to choose inline Spanish sentences.
  /// Partial landing translations must never activate that Spanish copy.
  bool get isTranslated => isSpanish;

  /// The language's own name, for the picker and the footer.
  String get languageName => localeDisplayName(localeCode);

  String _pick(Map<String, String> map, String key, String english) {
    if (!isSpanish) return english;
    final value = map[key];
    if (value == null || value.trim().isEmpty) return english;
    return value;
  }

  /// A missing key or language always preserves the caller's English text.
  String _local(String key, String fallback) {
    final value = detailTranslations[localeCode]?[key] ?? landingTranslations[localeCode]?[key];
    return value == null || value.trim().isEmpty ? fallback : value;
  }

  /// Extra labels keep the authored English and Spanish text as fallback.
  String local(String key, String fallback) => _local(key, fallback);

  bool get hasLandingPack => !isSpanish && landingTranslations.containsKey(localeCode);

  // ------------------------------------------------------------- navigation

  String nav(String key, String english) =>
      _local('nav.$key', _pick(esNavLabels, key, english));

  String pageTitle(String key, String english) =>
      _local('nav.$key', _pick(
          topicTitlesEs, '/$key', _pick(esPageTitles, key, english)));

  String pageIntro(String key, String english) => _pick(
      topicIntrosEs, '/$key', _pick(esPageIntros, key, english));

  String heading(String key, String english) =>
      _local('heading.$key', _pick(esHeadings, key, english));

  String action(String key, String english) =>
      _local('action.$key', _pick(esActions, key, english));

  String status(String key, String english) =>
      _local('status.$key', _pick(esStatus, key, english));

  String enquiry(String key, String english) =>
      _local('enquiry.$key', _pick(esEnquiry, key, english));

  /// Accessibility labels. Screen-reader text is content, so it is translated
  /// through the same path as everything else.
  String a11y(String key, String english) =>
      _local('a11y.$key', _pick(esA11y, key, english));

  /// Home page hero copy. Brand identifiers are never translated, so only the
  /// sentences around them are looked up here.
  String hero(String key, String english) =>
      _local('hero.$key', _pick(esHero, key, english));

  // ---------------------------------------------------------------- content

  /// Product copy, or null when this locale has none for that slug.
  ///
  /// Null means "use the English copy", which is why the return type is
  /// nullable rather than an empty object: an empty object would render as a
  /// blank card and look like a bug.
  EsProductCopy? product(String slug) => isSpanish ? esProducts[slug] : null;

  EsServiceCopy? service(String slug) => isSpanish ? esServices[slug] : null;

  /// Industries, or null when the caller should use the English list.
  List<EsIndustryCopy>? get industries => isSpanish ? esIndustries : null;

  List<EsConceptCopy>? get concepts => isSpanish ? esConcepts : null;

  List<EsFaqCopy>? get faqs => isSpanish ? esFaqs : null;

  // ----------------------------------------------------------------- counts

  /// "250 characters remaining" in the current locale.
  String charactersRemaining(int remaining, String english) =>
      isSpanish ? esCharactersRemaining(remaining) : english;
}
