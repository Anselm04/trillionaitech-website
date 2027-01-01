// The live language choice, shared by every widget.
//
// `locales.dart` says which languages exist, `locale_preference.dart` remembers
// the visitor's choice and `strings.dart` resolves copy for one language. This
// file joins them: one controller above `MaterialApp`, so the header, the hero,
// the product pages and the enquiry dialog all read the same language and all
// rebuild together when it changes.
//
// The controller takes its loader and saver as arguments. Production passes the
// real `LocalePreference`; tests pass fakes, which is how a saved choice, a
// corrupt stored value and a refused write are exercised without a browser.

import 'package:flutter/widgets.dart';

import 'locale_preference.dart';
import 'locales.dart';
import 'strings.dart';

/// Reads the remembered language. The value may be anything at all.
typedef LocaleLoader = Future<String> Function();

/// Stores a language. False means storage refused the write.
typedef LocaleSaver = Future<bool> Function(String code);

/// Holds the current language and keeps it in step with storage.
class LocaleController extends ChangeNotifier {
  LocaleController({
    String initialCode = defaultLocaleCode,
    LocaleLoader? load,
    LocaleSaver? save,
  })  : _code = LocalePreference.normalise(initialCode),
        _load = load ?? LocalePreference.load,
        _save = save ?? LocalePreference.save;

  final LocaleLoader _load;
  final LocaleSaver _save;

  String _code;
  bool _ready = false;
  int _generation = 0;

  @override
  void dispose() {
    _generation++;
    super.dispose();
  }

  /// The current language code. Always one the registry publishes.
  String get code => _code;

  /// True once the stored choice has been read.
  bool get ready => _ready;

  /// Resolved copy for the current language.
  SiteStrings get strings => SiteStrings(_code);

  /// True when anything on screen is a translation rather than the source text.
  bool get isTranslated => strings.isTranslated;

  /// Read the remembered choice.
  ///
  /// A store that throws, or a value that is not a language this build
  /// publishes, leaves the site in English rather than failing to start.
  Future<void> restore() async {
    final request = ++_generation;
    String stored;
    try {
      stored = await _load();
    } catch (_) {
      stored = defaultLocaleCode;
    }
    if (request != _generation) return;
    final String next = LocalePreference.normalise(stored);
    _ready = true;
    if (next != _code) _code = next;
    LocalePreference.setDocumentLanguage(next);
    notifyListeners();
  }

  /// Choose a language and remember it.
  ///
  /// The switch happens before storage is touched, so a refused write still
  /// changes the page for this visit. The result says whether the choice will
  /// survive a reload.
  Future<bool> select(String code) async {
    _generation++;
    _ready = true;
    final String next = LocalePreference.normalise(code);
    if (next != _code) {
      _code = next;
      LocalePreference.setDocumentLanguage(next);
      notifyListeners();
    }
    try {
      return await _save(next);
    } catch (_) {
      return false;
    }
  }
}

/// Publishes the [LocaleController] to the widget tree.
class LocaleScope extends InheritedNotifier<LocaleController> {
  const LocaleScope({
    super.key,
    required LocaleController controller,
    required super.child,
  }) : super(notifier: controller);

  /// The controller, or null when there is no scope above this widget.
  static LocaleController? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<LocaleScope>()?.notifier;

  /// The controller, or a detached English one.
  ///
  /// Widget tests build individual screens without the app around them, so a
  /// missing scope renders English rather than throwing.
  static LocaleController of(BuildContext context) =>
      maybeOf(context) ?? _detached;

  /// Resolved copy for the nearest scope, or English.
  static SiteStrings stringsOf(BuildContext context) => of(context).strings;

  static final LocaleController _detached = LocaleController();
}
