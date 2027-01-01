import 'dart:js_interop';

import 'content.dart' show refundPolicyUrl;

@JS('document.createElement')
external _PolicyLink _createElement(JSString tag);

extension type _PolicyLink(JSObject _) implements JSObject {
  external set href(JSString value);
  external set target(JSString value);
  external set rel(JSString value);
  external void click();
}

/// Only invoked by the visitor. Never forward the preview URL or its query.
void openRefundPolicy() {
  try {
    final link = _createElement('a'.toJS);
    link.href = refundPolicyUrl.toJS;
    link.target = '_blank'.toJS;
    link.rel = 'noopener noreferrer'.toJS;
    link.click();
  } catch (_) {
    // The contact page also reveals the address on tap.
  }
}
