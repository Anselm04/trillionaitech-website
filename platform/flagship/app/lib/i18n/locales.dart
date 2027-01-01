// The single registry of languages this build can actually render.
//
// One list, imported by the lookup layer, the picker and the tests. If a
// language is not here it is not offered, because offering a language that
// resolves to English tells the visitor their language is supported when it is
// not. Adding a language is a deliberate act: translate first, then add it here.

/// English (New Zealand) is the source language and the fallback.
const String defaultLocaleCode = 'en';

/// One selectable language.
class LocaleOption {
  const LocaleOption({
    required this.code,
    required this.name,
    required this.englishName,
  });

  /// BCP 47 language tag, as stored and compared.
  final String code;

  /// The language's own name, which is what a picker should show.
  final String name;

  /// The English name, so search and screen readers can match "Spanish".
  final String englishName;
}

/// Every language with complete interface copy.
///
/// Two entries today. This is not a limitation to apologise for — it is the
/// honest count of what has been translated and reviewed.
const List<LocaleOption> supportedLocales = <LocaleOption>[
  LocaleOption(code: 'en', name: 'English', englishName: 'English'),
  LocaleOption(code: 'es', name: 'Español', englishName: 'Spanish'),
];

/// The codes, in display order.
List<String> get supportedLocaleCodes =>
    supportedLocales.map((locale) => locale.code).toList(growable: false);

/// True when this build can render the language.
bool isSupportedLocale(String code) =>
    supportedLocales.any((locale) => locale.code == code);

/// The language's own name, or English when the code is unknown.
String localeDisplayName(String code) {
  for (final locale in supportedLocales) {
    if (locale.code == code) return locale.name;
  }
  return 'English';
}

/// The English name, for search and assistive technology.
String localeEnglishName(String code) {
  for (final locale in supportedLocales) {
    if (locale.code == code) return locale.englishName;
  }
  return 'English';
}
