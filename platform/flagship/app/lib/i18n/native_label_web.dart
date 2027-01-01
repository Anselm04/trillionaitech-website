// Use the OS emoji and local script fonts in the picker. Do not make
// CanvasKit fetch fallback families each time the header is opened.
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'package:flutter/material.dart';

Widget nativeLabel(String text, {required double size, required Color color,
    double? width, bool rtl = false}) {
  final hex = (color.toARGB32() & 0xffffff).toRadixString(16).padLeft(6, '0');
  return SizedBox(
    width: width, height: size * 1.6,
    child: IgnorePointer(
      child: HtmlElementView.fromTagName(
        key: ValueKey('label-$text-$size-$hex'),
        tagName: 'span',
        onElementCreated: (Object element) {
          final span = element as JSObject;
          span.setProperty('textContent'.toJS, text.toJS);
          span.setProperty('dir'.toJS, (rtl ? 'rtl' : 'ltr').toJS);
          final style = span.getProperty<JSObject>('style'.toJS);
          style.setProperty('cssText'.toJS,
            ('display:flex;align-items:center;pointer-events:none;width:100%;height:100%;'
              'font:500 ${size}px system-ui,sans-serif;color:#$hex').toJS);
        },
      ),
    ),
  );
}
