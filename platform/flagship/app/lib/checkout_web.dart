import 'dart:js_interop';

@JS('window.location.assign')
external void _assign(JSString destination);

void navigateCheckout(Uri destination) => _assign(destination.toString().toJS);
