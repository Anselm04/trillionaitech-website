import 'appearance_store.dart';

/// A store that remembers nothing.
///
/// Used where the platform offers no storage at all. The visitor's choice still
/// applies for the session; it is simply not remembered for the next visit.
class NoopAppearanceStore implements AppearanceStore {
  const NoopAppearanceStore();

  @override
  String? read() => null;

  @override
  void write(String value) {}
}

/// The store this build falls back to.
const AppearanceStore store = NoopAppearanceStore();
