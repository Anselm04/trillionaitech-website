import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import 'appearance_store.dart';

/// The browser's localStorage, reached with the SDK only — no package needed.
///
/// Every access is wrapped. Private browsing, blocked cookies and a full quota
/// all make localStorage throw, and a visitor must still get the appearance they
/// asked for even when nothing can be remembered.
class WebAppearanceStore implements AppearanceStore {
  const WebAppearanceStore();

  /// Namespaced so it cannot collide with another app on the same origin.
  static const String key = 'trillionai.appearance';

  @override
  String? read() {
    try {
      final JSObject? storage = _storage();
      if (storage == null) return null;
      final JSAny? value = storage.callMethod<JSAny?>('getItem'.toJS, key.toJS);
      if (value == null || value.isUndefinedOrNull) return null;
      return (value as JSString).toDart;
    } catch (_) {
      return null;
    }
  }

  @override
  void write(String value) {
    try {
      final JSObject? storage = _storage();
      if (storage == null) return;
      storage.callMethod<JSAny?>('setItem'.toJS, key.toJS, value.toJS);
    } catch (_) {
      /* Storage denied. The choice still applies for this session. */
    }
  }

  /// localStorage, or null when the browser refuses to hand it over.
  JSObject? _storage() {
    final JSAny? storage = globalContext['localStorage'.toJS];
    if (storage == null || storage.isUndefinedOrNull) return null;
    return storage as JSObject;
  }
}

/// The store this build falls back to.
const AppearanceStore store = WebAppearanceStore();
