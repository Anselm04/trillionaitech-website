import 'dart:js_interop';

import 'content.dart' show PublicMailbox;

@JS('document.createElement')
external _MailLink _createElement(JSString tag);

extension type _MailLink(JSObject _) implements JSObject {
  external set href(JSString value);
  external set rel(JSString value);
  external void click();
}

/// A user gesture requests a draft in the visitor's own mail app. The browser
/// cannot report whether the visitor has a handler or sends the message.
void openEmailApp(PublicMailbox mailbox) {
  final link = _createElement('a'.toJS);
  link.href = mailbox.uri.toString().toJS;
  link.rel = 'noopener noreferrer'.toJS;
  link.click();
}
