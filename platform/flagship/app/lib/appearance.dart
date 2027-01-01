import 'package:flutter/foundation.dart';

import 'appearance_platform.dart';
import 'appearance_store.dart';

/// The two appearances the site offers.
enum Appearance {
  dark,
  light;

  /// The name written to storage.
  ///
  /// Stable on purpose: renaming an enum value would silently forget every
  /// visitor who has already chosen.
  String get storageName => name;

  /// Read a stored value, or null when it is missing or unrecognised.
  static Appearance? parse(Object? raw) {
    if (raw is! String) return null;
    return switch (raw.trim().toLowerCase()) {
      'dark' => Appearance.dark,
      'light' => Appearance.light,
      _ => null,
    };
  }
}

/// Holds the visitor's appearance and remembers it between visits.
///
/// Light is the default: the site opens on its warm ivory daylight design
/// whatever the device is set to, and dark is kept for visitors who ask for
/// it. The choice is remembered only when storage actually accepted it.
class AppearanceController extends ChangeNotifier {
  AppearanceController({
    AppearanceStore? store,
    Appearance fallback = Appearance.light,
  })  : _store = store ?? platformAppearanceStore,
        _fallback = fallback,
        _value = fallback;

  final AppearanceStore _store;
  final Appearance _fallback;

  Appearance _value;

  Appearance get value => _value;

  bool get isDark => _value == Appearance.dark;

  /// Read the remembered choice.
  ///
  /// A missing, unreadable or unrecognised value falls back to light rather
  /// than throwing, so a corrupted entry cannot stop the site rendering.
  Appearance load() {
    final Appearance next = Appearance.parse(_read()) ?? _fallback;
    if (next != _value) {
      _value = next;
      notifyListeners();
    }
    return _value;
  }

  /// Flip between the two appearances and remember the result.
  void toggle() => set(isDark ? Appearance.light : Appearance.dark);

  /// Choose an appearance and remember it.
  void set(Appearance next) {
    if (next == _value) return;
    _value = next;
    _write(next.storageName);
    notifyListeners();
  }

  String? _read() {
    try {
      return _store.read();
    } catch (_) {
      return null;
    }
  }

  void _write(String value) {
    try {
      _store.write(value);
    } catch (_) {
      /* Denied storage: the choice still applies for this session. */
    }
  }
}
