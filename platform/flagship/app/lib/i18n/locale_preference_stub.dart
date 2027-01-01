// Native (non-web) adapter for the language preference.
//
// There is no persistence here yet, and this file says so rather than pretending
// otherwise: every read returns null and every write reports failure. The UI
// therefore falls back to English on launch and keeps the visitor's choice for
// the session only.
//
// When native persistence is added it belongs in this file (shared_preferences
// or a file in the app support directory), behind the same three functions, so
// `locale_preference.dart` does not change.

/// Reads the stored language. Always null on native until persistence exists.
Future<String?> readLocale(String key) async => null;

/// Stores the language. Always false on native until persistence exists.
Future<bool> writeLocale(String key, String value) async => false;

/// Removes the stored language. Always false on native until persistence exists.
Future<bool> clearLocale(String key) async => false;

/// Non-browser targets have no document element.
void setDocumentLanguage(String code) {}
