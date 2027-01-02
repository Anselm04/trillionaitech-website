import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'checkout_stub.dart' if (dart.library.js_interop) 'checkout_web.dart';
import 'main.dart' show endpoint, freshId;
import 'i18n/locale_scope.dart';
import 'test_checkout.dart' show sandboxCheckout;

// Only fixed-price, individually reviewed subscriptions may request a session.
// Contract, free, and indicative tiers never enter the automatic payment flow.
// Amounts follow the owner-confirmed schedule in product_plans.dart; a server
// response whose unitAmount does not match is rejected, never charged.
const Map<String, Map<String, int>> monthlyPlanCents = {
  'appforge': {'Starter': 7900, 'Builder': 24900, 'Studio': 69900},
  'marketing': {'Starter': 14900, 'Growth': 49900, 'Agency': 149900},
};

bool enterpriseContact(String tier) => tier == 'Enterprise';

bool isWebsite(Uri uri) =>
    uri.scheme == 'https' && uri.port == 443 && uri.userInfo.isEmpty &&
    const {'trillionaitech.com', 'www.trillionaitech.com'}.contains(uri.host);

enum PlanBlock implements Exception { signedOut, existingOrder }

/// Only the product server can authorize a sale. An unavailable product
/// returns null. A malformed or mismatched response is never navigated to.
Future<Uri?> planPaymentUrl(http.Client client, Uri api, String slug, String tier,
    String requestId) async {
  final amount = monthlyPlanCents[slug]?[tier];
  if (amount == null || !isWebsite(api) || api.path != '/api/v1/checkout/sessions' ||
      api.hasQuery || api.hasFragment || sandboxCheckout) {
    throw const FormatException();
  }
  final req = http.Request('POST', api)
    ..followRedirects = false
    ..headers['content-type'] = 'application/json'
    ..body = jsonEncode({'slug': slug, 'tier': tier, 'requestId': requestId});
  final response = await client.send(req).timeout(const Duration(seconds: 12));
  if (response.statusCode != 200) {
    await response.stream.listen(null).cancel();
    if (response.statusCode == 401) throw PlanBlock.signedOut;
    if (response.statusCode == 409) throw PlanBlock.existingOrder;
    if (response.statusCode == 503) return null;
    throw const FormatException();
  }
  if (response.headers['content-type']?.split(';').first != 'application/json') {
    throw const FormatException();
  }
  final body = await response.stream.bytesToString().timeout(const Duration(seconds: 5));
  if (body.length > 9500) throw const FormatException();
  final result = jsonDecode(body);
  if (result is! Map || result['testMode'] != false || result['slug'] != slug ||
      result['tier'] != tier || result['currency'] != 'usd' ||
      result['unitAmount'] != amount || result['requestId'] != requestId ||
      result['url'] is! String) throw const FormatException();
  final address = result['url'] as String;
  if (!RegExp(r'^https://checkout\.stripe\.com/c/pay/cs_live_[A-Za-z0-9]{6,160}(?:#[^\s]*)?$')
      .hasMatch(address)) throw const FormatException();
  return Uri.parse(address);
}

/// Uses the same idempotency key when a delayed response needs to be retried.
/// No email or client-supplied account, amount, or payment link.
class PlanPayment extends StatefulWidget {
  const PlanPayment({super.key, required this.slug, required this.tier,
    required this.label, required this.spanish, required this.child,
    required this.style});
  final String slug, tier, label;
  final bool spanish;
  final Widget child;
  final ButtonStyle style;

  @override
  State<PlanPayment> createState() => _PlanPaymentState();
}

class _PlanPaymentState extends State<PlanPayment> {
  final _requestId = freshId();
  bool _busy = false;
  String? _message;

  Future<void> _pay() async {
    if (_busy) return;
    setState(() { _busy = true; _message = null; });
    final client = http.Client();
    try {
      final url = await planPaymentUrl(client, endpoint('checkout/sessions'),
          widget.slug, widget.tier, _requestId);
      if (!mounted || ModalRoute.of(context)?.isCurrent != true) return;
      if (url == null) {
        final s = LocaleScope.stringsOf(context);
        setState(() => _message = s.local('plan.closed', widget.spanish
            ? 'Este plan aún no está disponible. No se ha hecho ningún cargo.'
            : 'This plan isn’t available to buy yet. No charge has been made.'));
        return;
      }
      navigateCheckout(url);
    } on PlanBlock catch (reason) {
      if (!mounted) return;
      setState(() => _message = switch (reason) {
        PlanBlock.signedOut => widget.spanish
            ? 'Inicie sesión en el producto antes de pagar.'
            : 'Sign in to the product before continuing to checkout.',
        PlanBlock.existingOrder => widget.spanish
            ? 'Ya existe un pedido. Consulte su suscripción antes de continuar.'
            : 'An order already exists. Check your subscription before continuing.',
      });
    } catch (_) {
      if (mounted) setState(() => _message = widget.spanish
          ? 'No se pudo abrir el pago. Vuelva a intentarlo.'
          : 'Checkout could not open. Please try again.');
    } finally {
      client.close();
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min,
    children: [
      OutlinedButton(
        key: ValueKey('choose-${widget.slug}-${widget.tier}'),
        style: widget.style, onPressed: _busy ? null : _pay,
        child: _busy ? Text(widget.spanish ? 'Comprobando…' : 'Checking…') : widget.child,
      ),
      if (_message != null) Semantics(
        liveRegion: true, child: Text('${widget.label} · $_message'),
      ),
    ],
  );
}
