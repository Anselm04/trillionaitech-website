import 'appearance_store.dart';
import 'appearance_store_stub.dart'
    if (dart.library.js_interop) 'appearance_store_web.dart'
    if (dart.library.io) 'appearance_store_io.dart' as platform;

/// The store for the platform this build targets.
///
/// Web reads and writes localStorage; every other target forgets, so nothing
/// here can fail a native build or a widget test.
const AppearanceStore platformAppearanceStore = platform.store;
