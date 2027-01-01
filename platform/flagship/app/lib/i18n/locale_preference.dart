// Language choice persistence.
//
// One shared contract, two platform adapters:
//   * `locale_preference_web.dart`  — real `localStorage` via dart:js_interop
//   * `locale_preference_stub.dart` — no persistence on native, yet
//
// The adapter is deliberately dumb: it stores and returns a raw string. All
// validation, normalisation and fallback live here, so a corrupt or hostile
// stored value can never reach the UI as a locale the site cannot render.

import 'locale_preference_stub.dart'
    if (dart.library.js_interop) 'locale_preference_web.dart' as adapter;

/// Reads and writes the visitor's chosen language.
class LocalePreference {
  static void setDocumentLanguage(String code) =>
      adapter.setDocumentLanguage(normalise(code));


  const LocalePreference._();

  /// Storage key. Namespaced so it cannot collide with the theme preference.
  static const String storageKey = 'trillionai-locale';

  /// English is the default and the only complete language.
  static const String defaultCode = 'en';

  /// Languages with real, hand-written content.
  ///
  /// This list is the honest one: it must only ever contain a language whose
  /// strings and page content actually exist. Adding a code here without the
  /// content behind it would advertise a translation the site does not have.
  static const List<String> supported = <String>['en', 'es'];

  /// Maps anything at all onto a supported language code.
  ///
  /// Accepts regional and mixed-case forms (`es-NZ`, `ES_es`) and reduces them
  /// to the base language. Anything unrecognised — an empty string, a stale
  /// code, a JSON blob left by an older build — becomes English rather than
  /// throwing or rendering a blank interface.
  static String normalise(String? raw) {
    if (raw == null) return defaultCode;
    final String trimmed = raw.trim().toLowerCase();
    if (trimmed.isEmpty) return defaultCode;
    final String base = trimmed.split(RegExp('[-_]')).first;
    return supported.contains(base) ? base : defaultCode;
  }

  /// The stored language, or English when nothing usable is stored.
  static Future<String> load() async {
    final String? stored = await adapter.readLocale(storageKey);
    return normalise(stored);
  }

  /// Stores a language. Returns false when storage is unavailable or refused.
  ///
  /// Never throws: a blocked or full storage quota must not break the page, so
  /// the caller is told the save failed and the choice stays in memory.
  static Future<bool> save(String code) async {
    final String normalised = normalise(code);
    if (normalised == defaultCode) {
      // English is the default, so clearing keeps storage tidy and means a
      // future default change is picked up rather than pinned by an old value.
      return adapter.clearLocale(storageKey);
    }
    return adapter.writeLocale(storageKey, normalised);
  }

  /// Removes the stored choice. Returns false when storage is unavailable.
  static Future<bool> clear() => adapter.clearLocale(storageKey);
}
