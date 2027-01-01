// Web adapter for the language preference.
//
// Uses `localStorage` directly through dart:js_interop so the app gains no new
// dependency. Every call is wrapped: browsers throw on `localStorage` access in
// private modes, when storage is disabled by policy, or when the quota is full.
// A throw here would take down the page, so each function reports failure and
// lets the caller carry on in memory.

import 'dart:js_interop';
import 'dart:js_interop_unsafe';

/// The browser's `localStorage`.
///
/// Declared as an external global rather than reached through `window` so the
/// call site stays one line. Access itself can throw — see the try/catch in
/// every function below.
@JS('localStorage')
external JSObject get _localStorage;

/// Reads the stored language, or null when absent or unreadable.
Future<String?> readLocale(String key) async {
  try {
    final JSAny? raw = _localStorage.callMethod<JSAny?>('getItem'.toJS, key.toJS);
    if (raw == null) return null;
    return (raw as JSString).toDart;
  } catch (_) {
    // Storage blocked, disabled or otherwise unavailable.
    return null;
  }
}

/// Stores the language. Returns false when the browser refuses.
Future<bool> writeLocale(String key, String value) async {
  try {
    _localStorage.callMethod<JSAny?>('setItem'.toJS, key.toJS, value.toJS);
    return true;
  } catch (_) {
    // Quota exceeded, private mode, or storage disabled by policy.
    return false;
  }
}

/// Removes the stored language. Returns false when the browser refuses.
Future<bool> clearLocale(String key) async {
  try {
    _localStorage.callMethod<JSAny?>('removeItem'.toJS, key.toJS);
    return true;
  } catch (_) {
    return false;
  }
}

@JS('document.documentElement.lang')
external set _documentLanguage(JSString value);

/// Match the page language to the visible copy even if storage is blocked.
void setDocumentLanguage(String code) {
  _documentLanguage = (code == 'en' ? 'en-NZ' : code).toJS;
}
