/// Where the visitor's appearance choice is remembered.
///
/// Deliberately tiny and free of platform imports, so the same contract can be
/// backed by the browser's localStorage, by nothing at all on a platform that
/// has no such storage, or by an in-memory fake in a test.
abstract class AppearanceStore {
  /// The remembered value, or null when nothing usable is stored.
  ///
  /// Implementations must not throw: a browser that blocks storage is a normal
  /// condition, not something the page should surface to a visitor.
  String? read();

  /// Remember [value]. A store that cannot persist must ignore the call.
  void write(String value);
}
