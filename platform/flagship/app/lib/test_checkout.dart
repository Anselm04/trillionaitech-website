import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'checkout_stub.dart' if (dart.library.js_interop) 'checkout_web.dart';
import 'main.dart' show freshId, endpoint;

// Only controlled non-production rehearsals can present this action.
// The server separately checks the account, origin, price, currency and mode.
const sandboxCheckout = bool.fromEnvironment('TRILLION_CHECKOUT_TEST');

bool testPlanAllowed(String slug, String tier) =>
    (slug == 'appforge' && const {'Starter', 'Builder', 'Studio'}.contains(tier)) ||
    (slug == 'marketing' && const {'Starter', 'Growth', 'Agency', 'Enterprise'}.contains(tier));

Future<Uri> testCheckoutUrl(http.Client client, Uri api, String slug, String tier,
    String requestId) async {
  if (!testPlanAllowed(slug, tier)) throw const FormatException();
  final request = http.Request('POST', api)
    ..followRedirects = false
    ..headers['content-type'] = 'application/json'
    ..body = jsonEncode({'slug': slug, 'tier': tier, 'requestId': requestId});
  final res = await client.send(request).timeout(const Duration(seconds: 12));
  if (res.statusCode != 200 ||
      res.headers['content-type']?.split(';').first != 'application/json') {
    throw const FormatException();
  }
  final raw = await res.stream.bytesToString().timeout(const Duration(seconds: 5));
  if (raw.length > 9000) throw const FormatException();
  final data = jsonDecode(raw);
  if (data is! Map || data['testMode'] != true || data['url'] is! String) {
    throw const FormatException();
  }
  final url = Uri.parse(data['url'] as String);
  if (url.scheme != 'https' || url.host != 'checkout.stripe.com' ||
      url.userInfo.isNotEmpty || url.port != 443 ||
      !RegExp(r'^/c/pay/cs_test_[A-Za-z0-9]{6,160}$').hasMatch(url.path)) {
    throw const FormatException();
  }
  return url;
}

class TestCheckoutButton extends StatefulWidget {
  const TestCheckoutButton({super.key, required this.slug, required this.tier,
    required this.spanish});
  final String slug, tier;
  final bool spanish;

  @override
  State<TestCheckoutButton> createState() => _TestCheckoutButtonState();
}

class _TestCheckoutButtonState extends State<TestCheckoutButton> {
  final requestId = freshId();
  bool busy = false;
  bool failed = false;

  Future<void> _begin() async {
    if (!sandboxCheckout || busy) return;
    setState(() { busy = true; failed = false; });
    final client = http.Client();
    try {
      final destination = await testCheckoutUrl(client, endpoint('checkout/sessions'),
          widget.slug, widget.tier, requestId);
      if (mounted && ModalRoute.of(context)?.isCurrent == true) {
        navigateCheckout(destination);
      }
    } catch (_) {
      if (mounted) setState(() => failed = true);
    } finally {
      client.close();
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!sandboxCheckout || !testPlanAllowed(widget.slug, widget.tier)) {
      return const SizedBox.shrink();
    }
    return Column(mainAxisSize: MainAxisSize.min, children: [
      FilledButton(
        onPressed: busy ? null : _begin,
        child: Text(widget.spanish ? 'Continuar a Stripe (prueba)' : 'Continue to Stripe (test)'),
      ),
      if (failed) Text(widget.spanish ? 'Pago de prueba no disponible.' :
        'Test checkout unavailable. No payment taken.'),
    ]);
  }
}
