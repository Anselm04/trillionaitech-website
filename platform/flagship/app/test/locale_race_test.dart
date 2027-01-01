// Race conditions in the live language controller.
//
// `LocaleController` reads the remembered language asynchronously, and the
// visitor can change language at any moment, so a read and a choice can
// overlap. These tests pin the orderings that produce a visible bug:
//
//   * a slow restore resolving after a deliberate choice,
//   * a restore resolving after the controller is disposed,
//   * two restores overlapping, the older one resolving last.
//
// Each ordering is driven by a `Completer<String>` the test completes by hand,
// so the sequence is exact rather than timing-dependent. They run on the Dart
// VM, so the storage adapter is the native stub: no storage, no browser.

import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';

/// A loader whose result the test decides, one call at a time.
class _PendingLoads {
  final List<Completer<String>> _pending = <Completer<String>>[];

  /// How many reads the controller has started.
  int get started => _pending.length;

  /// The loader handed to the controller.
  Future<String> call() {
    final Completer<String> completer = Completer<String>();
    _pending.add(completer);
    return completer.future;
  }

  /// Answer the read at [index], oldest first.
  void resolve(int index, String code) {
    _pending[index].complete(code);
  }
}

/// A saver that accepts every write and records what it was given.
class _RecordingSaver {
  final List<String> saved = <String>[];

  Future<bool> call(String code) async {
    saved.add(code);
    return true;
  }
}

void main() {
  test('a restore that resolves after a choice does not undo it', () async {
    final _PendingLoads loads = _PendingLoads();
    final _RecordingSaver saver = _RecordingSaver();
    final LocaleController controller = LocaleController(
      load: loads.call,
      save: saver.call,
    );
    addTearDown(controller.dispose);

    int notifications = 0;
    controller.addListener(() {
      notifications++;
    });

    // The page starts in English and asks storage what was chosen last time.
    final Future<void> restoring = controller.restore();
    expect(loads.started, 1);
    expect(controller.code, 'en');

    // The visitor picks Spanish before storage answers.
    await controller.select('es');
    expect(controller.code, 'es');
    expect(controller.ready, isTrue);
    expect(notifications, 1);
    expect(saver.saved, <String>['es']);

    // Storage finally answers with the old value.
    loads.resolve(0, 'en');
    await restoring;

    expect(
      controller.code,
      'es',
      reason: 'a stale restore overrode the language the visitor chose',
    );
    expect(
      notifications,
      1,
      reason: 'the stale restore rebuilt the page a second time',
    );
    expect(saver.saved, <String>['es'], reason: 'the choice was saved twice');
  });

  test('a restore that resolves after dispose neither notifies nor throws',
      () async {
    final _PendingLoads loads = _PendingLoads();
    final LocaleController controller = LocaleController(
      load: loads.call,
      save: (String code) async => true,
    );

    int notifications = 0;
    controller.addListener(() {
      notifications++;
    });

    final Future<void> restoring = controller.restore();
    expect(loads.started, 1);

    // The widget tree goes away while the read is still in flight.
    controller.dispose();

    loads.resolve(0, 'es');

    // A notify after dispose throws, so completing normally is the assertion.
    await expectLater(restoring, completes);

    expect(notifications, 0,
        reason: 'a disposed controller notified its listeners');
    expect(controller.ready, isFalse,
        reason: 'the abandoned restore still wrote state');
    expect(controller.code, 'en',
        reason: 'the abandoned restore still changed the language');
  });

  test('the newest of two overlapping restores wins', () async {
    final _PendingLoads loads = _PendingLoads();
    final LocaleController controller = LocaleController(
      load: loads.call,
      save: (String code) async => true,
    );
    addTearDown(controller.dispose);

    int notifications = 0;
    controller.addListener(() {
      notifications++;
    });

    final Future<void> older = controller.restore();
    final Future<void> newer = controller.restore();
    expect(loads.started, 2);

    // The newer read answers first and is applied.
    loads.resolve(1, 'es');
    await newer;
    expect(controller.code, 'es');
    expect(controller.ready, isTrue);

    // The older read answers last. It is stale and must be discarded.
    loads.resolve(0, 'en');
    await older;

    expect(controller.code, 'es', reason: 'the older restore won');
    expect(notifications, 1,
        reason: 'only the winning restore should rebuild the page');
  });
}
