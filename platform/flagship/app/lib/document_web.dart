import 'dart:js_interop';

@JS('document.title')
external set _title(JSString value);

@JS('document.querySelector')
external _MetaElement? _select(JSString selector);

extension type _MetaElement(JSObject _) implements JSObject {
  external set content(JSString value);
}

void updatePageMetadata(String title, String description) {
  _title = title.toJS;
  _select('meta[name="description"]'.toJS)?.content = description.toJS;
}
