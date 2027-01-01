import 'dart:convert';
import 'dart:js_interop';

@JS('document.createElement')
external _Anchor _createElement(JSString tag);

extension type _Anchor(JSObject _) implements JSObject {
  external set href(JSString value);
  external set download(JSString? value);
  external JSString? get download;
  external void click();
}

/// Download the server's exact UTF-8 calendar data on a user gesture.
/// A detached download link needs no external calendar app or network request.
bool downloadCalendar(String contents) {
  try {
    final link = _createElement('a'.toJS);
    if (link.download == null) return false;
    link.download = 'trillionai-test-consultation.ics'.toJS;
    link.href = Uri.dataFromString(contents,
        mimeType: 'text/calendar', encoding: utf8, base64: true).toString().toJS;
    link.click();
    return true;
  } catch (_) {
    return false;
  }
}
