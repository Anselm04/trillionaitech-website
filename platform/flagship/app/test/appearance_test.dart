import 'package:flutter_test/flutter_test.dart';

import '../lib/appearance.dart';
import '../lib/appearance_store.dart';

/// A store that keeps what it is given, like a working localStorage.
class _MemoryStore implements AppearanceStore {
  _MemoryStore([this.value]);

  String? value;
  int writes = 0;

  @override
  String? read() => value;

  @override
  void write(String next) {
    value = next;
    writes += 1;
  }
}

/// A store that throws on every access, like a browser that blocks storage.
class _DeniedStore implements AppearanceStore {
  @override
  String? read() => throw StateError('storage denied');

  @override
  void write(String value) => throw StateError('storage denied');
}

void main() {
  group('appearance preference', () {
    test('dark is the default when nothing has been stored', () {
      final AppearanceController controller =
          AppearanceController(store: _MemoryStore());
      expect(controller.load(), Appearance.dark);
      expect(controller.isDark, isTrue);
    });

    test('a chosen appearance round trips through the store', () {
      final _MemoryStore store = _MemoryStore();

      final AppearanceController first = AppearanceController(store: store);
      first.load();
      first.set(Appearance.light);
      expect(store.value, 'light');

      final AppearanceController second = AppearanceController(store: store);
      expect(second.load(), Appearance.light);
      expect(second.isDark, isFalse);
    });

    test('toggling flips the appearance and persists each change', () {
      final _MemoryStore store = _MemoryStore();
      final AppearanceController controller = AppearanceController(store: store);
      controller.load();

      controller.toggle();
      expect(controller.value, Appearance.light);
      expect(store.value, 'light');

      controller.toggle();
      expect(controller.value, Appearance.dark);
      expect(store.value, 'dark');
    });

    test('a corrupt stored value falls back to dark', () {
      for (final String raw in <String>[
        '',
        '   ',
        'purple',
        '{"dark":true}',
        'darkmode',
        'null',
      ]) {
        final AppearanceController controller =
            AppearanceController(store: _MemoryStore(raw));
        expect(controller.load(), Appearance.dark, reason: raw);
      }
    });

    test('a stored value is matched without regard to case or padding', () {
      final AppearanceController controller =
          AppearanceController(store: _MemoryStore('  Light '));
      expect(controller.load(), Appearance.light);
    });

    test('denied storage still applies the choice for the session', () {
      final AppearanceController controller =
          AppearanceController(store: _DeniedStore());

      expect(controller.load(), Appearance.dark);
      expect(() => controller.toggle(), returnsNormally);
      expect(controller.value, Appearance.light);
    });

    test('choosing the appearance already in use writes nothing', () {
      final _MemoryStore store = _MemoryStore();
      final AppearanceController controller = AppearanceController(store: store);
      controller.load();

      controller.set(Appearance.dark);
      expect(store.writes, 0);
    });

    test('listeners are told once per real change', () {
      final AppearanceController controller =
          AppearanceController(store: _MemoryStore());
      controller.load();

      int notified = 0;
      controller.addListener(() => notified += 1);

      controller.set(Appearance.dark);
      expect(notified, 0);

      controller.set(Appearance.light);
      expect(notified, 1);

      controller.set(Appearance.light);
      expect(notified, 1);
    });

    test('the stored name is the one the parser accepts', () {
      for (final Appearance appearance in Appearance.values) {
        expect(Appearance.parse(appearance.storageName), appearance);
      }
    });
  });
}
