/// English (New Zealand) is the source language and fallback.
const String defaultLocaleCode = 'en';

/// A flag is a visual hint. Always identify a language by name as well.
class LocaleOption {
  const LocaleOption({
    required this.code,
    required this.name,
    required this.englishName,
    required this.flag,
    this.rtl = false,
  });

  final String code;
  final String name;
  final String englishName;
  final String flag;
  final bool rtl;

  bool matches(String query) {
    final needle = _fold(query.trim());
    return needle.isEmpty ||
        _fold(name).contains(needle) ||
        _fold(englishName).contains(needle) ||
        code == needle;
  }

  static String _fold(String value) {
    const groups = {
      'a': 'āáàâäã',
      'e': 'ēéèêë',
      'i': 'īíìîï',
      'o': 'ōóòôöõ',
      'u': 'ūúùûü',
      'n': 'ñ',
      'c': 'ç',
    };
    var result = value.toLowerCase();
    for (final group in groups.entries) {
      for (final character in group.value.split('')) {
        result = result.replaceAll(character, group.key);
      }
    }
    return result;
  }
}

/// English and Spanish include detailed pages. Other entries have translated
/// navigation, landing copy and availability labels with explicit fallback.
const List<LocaleOption> supportedLocales = <LocaleOption>[
  LocaleOption(code: 'en', name: 'English', englishName: 'English', flag: '🇳🇿'),
  LocaleOption(code: 'es', name: 'Español', englishName: 'Spanish', flag: '🇪🇸'),
  LocaleOption(code: 'mi', name: 'Te reo Māori', englishName: 'Māori', flag: '🇳🇿'),
  LocaleOption(code: 'ar', name: 'العربية', englishName: 'Arabic', flag: '🇸🇦', rtl: true),
  LocaleOption(code: 'zh', name: '简体中文', englishName: 'Chinese (Simplified)', flag: '🇨🇳'),
  LocaleOption(code: 'fr', name: 'Français', englishName: 'French', flag: '🇫🇷'),
  LocaleOption(code: 'de', name: 'Deutsch', englishName: 'German', flag: '🇩🇪'),
  LocaleOption(code: 'hi', name: 'हिन्दी', englishName: 'Hindi', flag: '🇮🇳'),
  LocaleOption(code: 'it', name: 'Italiano', englishName: 'Italian', flag: '🇮🇹'),
  LocaleOption(code: 'ja', name: '日本語', englishName: 'Japanese', flag: '🇯🇵'),
  LocaleOption(code: 'ko', name: '한국어', englishName: 'Korean', flag: '🇰🇷'),
  LocaleOption(code: 'pt', name: 'Português', englishName: 'Portuguese', flag: '🇧🇷'),
];

List<String> get supportedLocaleCodes =>
    supportedLocales.map((locale) => locale.code).toList(growable: false);

bool isSupportedLocale(String code) =>
    supportedLocales.any((locale) => locale.code == code);

LocaleOption localeOption(String code) => supportedLocales.firstWhere(
      (locale) => locale.code == code,
      orElse: () => supportedLocales.first,
    );

String localeDisplayName(String code) => localeOption(code).name;

String localeEnglishName(String code) => localeOption(code).englishName;
