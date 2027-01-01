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
  LocaleOption(code: "af", name: "Afrikaans", englishName: "Afrikaans", flag: "🇿🇦"),
  LocaleOption(code: "ak", name: "Twi", englishName: "Akan (Twi)", flag: "🇬🇭"),
  LocaleOption(code: "sq", name: "Shqip", englishName: "Albanian", flag: "🇦🇱"),
  LocaleOption(code: "am", name: "አማርኛ", englishName: "Amharic", flag: "🇪🇹"),
  LocaleOption(code: "hy", name: "Հայերեն", englishName: "Armenian", flag: "🇦🇲"),
  LocaleOption(code: "as", name: "অসমীয়া", englishName: "Assamese", flag: "🇮🇳"),
  LocaleOption(code: "ay", name: "Aymar aru", englishName: "Aymara", flag: "🇧🇴"),
  LocaleOption(code: "az", name: "Azərbaycanca", englishName: "Azerbaijani", flag: "🇦🇿"),
  LocaleOption(code: "bm", name: "Bamanankan", englishName: "Bambara", flag: "🇲🇱"),
  LocaleOption(code: "bn", name: "বাংলা", englishName: "Bangla", flag: "🇧🇩"),
  LocaleOption(code: "ba", name: "Башҡортса", englishName: "Bashkir", flag: "🇷🇺"),
  LocaleOption(code: "eu", name: "Euskara", englishName: "Basque", flag: "🇪🇸"),
  LocaleOption(code: "be", name: "Беларуская", englishName: "Belarusian", flag: "🇧🇾"),
  LocaleOption(code: "bho", name: "भोजपुरी", englishName: "Bhojpuri", flag: "🇮🇳"),
  LocaleOption(code: "bs", name: "Bosanski", englishName: "Bosnian", flag: "🇧🇦"),
  LocaleOption(code: "bg", name: "Български", englishName: "Bulgarian", flag: "🇧🇬"),
  LocaleOption(code: "my", name: "မြန်မာ", englishName: "Burmese", flag: "🇲🇲"),
  LocaleOption(code: "ca", name: "Català", englishName: "Catalan", flag: "🇪🇸"),
  LocaleOption(code: "ceb", name: "Cebuano", englishName: "Cebuano", flag: "🇵🇭"),
  LocaleOption(code: "ckb", name: "کوردیی ناوەندی", englishName: "Central Kurdish (Sorani)", flag: "🇮🇶", rtl: true),
  LocaleOption(code: "ny", name: "Chichewa", englishName: "Chichewa", flag: "🇲🇼"),
  LocaleOption(code: "co", name: "Corsu", englishName: "Corsican", flag: "🇫🇷"),
  LocaleOption(code: "hr", name: "Hrvatski", englishName: "Croatian", flag: "🇭🇷"),
  LocaleOption(code: "cs", name: "Čeština", englishName: "Czech", flag: "🇨🇿"),
  LocaleOption(code: "da", name: "Dansk", englishName: "Danish", flag: "🇩🇰"),
  LocaleOption(code: "dv", name: "ދިވެހި", englishName: "Divehi", flag: "🇲🇻", rtl: true),
  LocaleOption(code: "doi", name: "डोगरी", englishName: "Dogri", flag: "🇮🇳"),
  LocaleOption(code: "nl", name: "Nederlands", englishName: "Dutch", flag: "🇳🇱"),
  LocaleOption(code: "eo", name: "Esperanto", englishName: "Esperanto", flag: "🇺🇳"),
  LocaleOption(code: "et", name: "Eesti", englishName: "Estonian", flag: "🇪🇪"),
  LocaleOption(code: "ee", name: "Eʋegbe", englishName: "Ewe", flag: "🇬🇭"),
  LocaleOption(code: "tl", name: "Filipino", englishName: "Filipino", flag: "🇵🇭"),
  LocaleOption(code: "fi", name: "Suomi", englishName: "Finnish", flag: "🇫🇮"),
  LocaleOption(code: "gl", name: "Galego", englishName: "Galician", flag: "🇪🇸"),
  LocaleOption(code: "lg", name: "Luganda", englishName: "Ganda", flag: "🇺🇬"),
  LocaleOption(code: "ka", name: "ქართული", englishName: "Georgian", flag: "🇬🇪"),
  LocaleOption(code: "el", name: "Ελληνικά", englishName: "Greek", flag: "🇬🇷"),
  LocaleOption(code: "gn", name: "Avañe'ẽ", englishName: "Guarani", flag: "🇵🇾"),
  LocaleOption(code: "gu", name: "ગુજરાતી", englishName: "Gujarati", flag: "🇮🇳"),
  LocaleOption(code: "ht", name: "Kreyòl ayisyen", englishName: "Haitian Creole", flag: "🇭🇹"),
  LocaleOption(code: "ha", name: "Hausa", englishName: "Hausa", flag: "🇳🇬"),
  LocaleOption(code: "haw", name: "ʻŌlelo Hawaiʻi", englishName: "Hawaiian", flag: "🇺🇸"),
  LocaleOption(code: "he", name: "עברית", englishName: "Hebrew", flag: "🇮🇱", rtl: true),
  LocaleOption(code: "hmn", name: "Hmong", englishName: "Hmong", flag: "🇱🇦"),
  LocaleOption(code: "hu", name: "Magyar", englishName: "Hungarian", flag: "🇭🇺"),
  LocaleOption(code: "is", name: "Íslenska", englishName: "Icelandic", flag: "🇮🇸"),
  LocaleOption(code: "ig", name: "Igbo", englishName: "Igbo", flag: "🇳🇬"),
  LocaleOption(code: "ilo", name: "Ilokano", englishName: "Iloko", flag: "🇵🇭"),
  LocaleOption(code: "id", name: "Bahasa Indonesia", englishName: "Indonesian", flag: "🇮🇩"),
  LocaleOption(code: "ga", name: "Gaeilge", englishName: "Irish", flag: "🇮🇪"),
  LocaleOption(code: "jv", name: "Basa Jawa", englishName: "Javanese", flag: "🇮🇩"),
  LocaleOption(code: "kn", name: "ಕನ್ನಡ", englishName: "Kannada", flag: "🇮🇳"),
  LocaleOption(code: "kk", name: "Қазақша", englishName: "Kazakh", flag: "🇰🇿"),
  LocaleOption(code: "km", name: "ខ្មែរ", englishName: "Khmer", flag: "🇰🇭"),
  LocaleOption(code: "rw", name: "Kinyarwanda", englishName: "Kinyarwanda", flag: "🇷🇼"),
  LocaleOption(code: "kri", name: "Krio", englishName: "Krio", flag: "🇸🇱"),
  LocaleOption(code: "ku", name: "Kurdî", englishName: "Kurdish (Kurmanji)", flag: "🇹🇷"),
  LocaleOption(code: "ky", name: "Кыргызча", englishName: "Kyrgyz", flag: "🇰🇬"),
  LocaleOption(code: "lo", name: "ລາວ", englishName: "Lao", flag: "🇱🇦"),
  LocaleOption(code: "la", name: "Latina", englishName: "Latin", flag: "🇻🇦"),
  LocaleOption(code: "lv", name: "Latviešu", englishName: "Latvian", flag: "🇱🇻"),
  LocaleOption(code: "ln", name: "Lingála", englishName: "Lingala", flag: "🇨🇩"),
  LocaleOption(code: "lt", name: "Lietuvių", englishName: "Lithuanian", flag: "🇱🇹"),
  LocaleOption(code: "lb", name: "Lëtzebuergesch", englishName: "Luxembourgish", flag: "🇱🇺"),
  LocaleOption(code: "mk", name: "Македонски", englishName: "Macedonian", flag: "🇲🇰"),
  LocaleOption(code: "mai", name: "मैथिली", englishName: "Maithili", flag: "🇮🇳"),
  LocaleOption(code: "mg", name: "Malagasy", englishName: "Malagasy", flag: "🇲🇬"),
  LocaleOption(code: "ms", name: "Bahasa Melayu", englishName: "Malay", flag: "🇲🇾"),
  LocaleOption(code: "ml", name: "മലയാളം", englishName: "Malayalam", flag: "🇮🇳"),
  LocaleOption(code: "mt", name: "Malti", englishName: "Maltese", flag: "🇲🇹"),
  LocaleOption(code: "mni", name: "মৈতৈলোন্", englishName: "Manipuri (Meitei)", flag: "🇮🇳"),
  LocaleOption(code: "mn", name: "Монгол", englishName: "Mongolian", flag: "🇲🇳"),
  LocaleOption(code: "ne", name: "नेपाली", englishName: "Nepali", flag: "🇳🇵"),
  LocaleOption(code: "nso", name: "Sepedi", englishName: "Northern Sotho (Sepedi)", flag: "🇿🇦"),
  LocaleOption(code: "no", name: "Norsk", englishName: "Norwegian", flag: "🇳🇴"),
  LocaleOption(code: "or", name: "ଓଡ଼ିଆ", englishName: "Odia", flag: "🇮🇳"),
  LocaleOption(code: "om", name: "Afaan Oromoo", englishName: "Oromo", flag: "🇪🇹"),
  LocaleOption(code: "ps", name: "پښتو", englishName: "Pashto", flag: "🇦🇫", rtl: true),
  LocaleOption(code: "fa", name: "فارسی", englishName: "Persian", flag: "🇮🇷", rtl: true),
  LocaleOption(code: "pl", name: "Polski", englishName: "Polish", flag: "🇵🇱"),
  LocaleOption(code: "pa", name: "ਪੰਜਾਬੀ", englishName: "Punjabi", flag: "🇮🇳"),
  LocaleOption(code: "qu", name: "Runasimi", englishName: "Quechua", flag: "🇵🇪"),
  LocaleOption(code: "ro", name: "Română", englishName: "Romanian", flag: "🇷🇴"),
  LocaleOption(code: "ru", name: "Русский", englishName: "Russian", flag: "🇷🇺"),
  LocaleOption(code: "sm", name: "Gagana Samoa", englishName: "Samoan", flag: "🇼🇸"),
  LocaleOption(code: "sa", name: "संस्कृतम्", englishName: "Sanskrit", flag: "🇮🇳"),
  LocaleOption(code: "gd", name: "Gàidhlig", englishName: "Scottish Gaelic", flag: "🇬🇧"),
  LocaleOption(code: "sr", name: "Српски", englishName: "Serbian", flag: "🇷🇸"),
  LocaleOption(code: "sn", name: "Shona", englishName: "Shona", flag: "🇿🇼"),
  LocaleOption(code: "sd", name: "سنڌي", englishName: "Sindhi", flag: "🇵🇰", rtl: true),
  LocaleOption(code: "si", name: "සිංහල", englishName: "Sinhala", flag: "🇱🇰"),
  LocaleOption(code: "sk", name: "Slovenčina", englishName: "Slovak", flag: "🇸🇰"),
  LocaleOption(code: "sl", name: "Slovenščina", englishName: "Slovenian", flag: "🇸🇮"),
  LocaleOption(code: "so", name: "Soomaali", englishName: "Somali", flag: "🇸🇴"),
  LocaleOption(code: "st", name: "Sesotho", englishName: "Southern Sotho", flag: "🇱🇸"),
  LocaleOption(code: "su", name: "Basa Sunda", englishName: "Sundanese", flag: "🇮🇩"),
  LocaleOption(code: "sw", name: "Kiswahili", englishName: "Swahili", flag: "🇰🇪"),
  LocaleOption(code: "sv", name: "Svenska", englishName: "Swedish", flag: "🇸🇪"),
  LocaleOption(code: "tg", name: "Тоҷикӣ", englishName: "Tajik", flag: "🇹🇯"),
  LocaleOption(code: "ta", name: "தமிழ்", englishName: "Tamil", flag: "🇮🇳"),
  LocaleOption(code: "tt", name: "Татарча", englishName: "Tatar", flag: "🇷🇺"),
  LocaleOption(code: "te", name: "తెలుగు", englishName: "Telugu", flag: "🇮🇳"),
  LocaleOption(code: "th", name: "ไทย", englishName: "Thai", flag: "🇹🇭"),
  LocaleOption(code: "ti", name: "ትግርኛ", englishName: "Tigrinya", flag: "🇪🇷"),
  LocaleOption(code: "ts", name: "Ritsonga", englishName: "Tsonga", flag: "🇿🇦"),
  LocaleOption(code: "tr", name: "Türkçe", englishName: "Turkish", flag: "🇹🇷"),
  LocaleOption(code: "tk", name: "Türkmençe", englishName: "Turkmen", flag: "🇹🇲"),
  LocaleOption(code: "uk", name: "Українська", englishName: "Ukrainian", flag: "🇺🇦"),
  LocaleOption(code: "ur", name: "اردو", englishName: "Urdu", flag: "🇵🇰", rtl: true),
  LocaleOption(code: "ug", name: "ئۇيغۇرچە", englishName: "Uyghur", flag: "🇨🇳", rtl: true),
  LocaleOption(code: "uz", name: "O‘zbekcha", englishName: "Uzbek", flag: "🇺🇿"),
  LocaleOption(code: "vi", name: "Tiếng Việt", englishName: "Vietnamese", flag: "🇻🇳"),
  LocaleOption(code: "cy", name: "Cymraeg", englishName: "Welsh", flag: "🇬🇧"),
  LocaleOption(code: "fy", name: "Frysk", englishName: "Western Frisian", flag: "🇳🇱"),
  LocaleOption(code: "xh", name: "isiXhosa", englishName: "Xhosa", flag: "🇿🇦"),
  LocaleOption(code: "yi", name: "ייִדיש", englishName: "Yiddish", flag: "🇮🇱", rtl: true),
  LocaleOption(code: "yo", name: "Yorùbá", englishName: "Yoruba", flag: "🇳🇬"),
  LocaleOption(code: "zu", name: "isiZulu", englishName: "Zulu", flag: "🇿🇦"),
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
