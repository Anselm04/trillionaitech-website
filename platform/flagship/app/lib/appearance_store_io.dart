import 'appearance_store.dart';
import 'appearance_store_stub.dart' show NoopAppearanceStore;

/// Native builds have no localStorage, so nothing is remembered.
///
/// A file-backed store would need a path provider and write permission; until
/// there is a reason to ask for either, forgetting is the safe behaviour. The
/// choice still applies for the session.
const AppearanceStore store = NoopAppearanceStore();
