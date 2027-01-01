import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:trillionai_flagship/plan_payment.dart';
import 'package:trillionai_flagship/product_plans.dart';
import 'package:trillionai_flagship/test_checkout.dart';

void main() {
  final api = Uri.parse('https://trillionaitech.com/api/v1/checkout/sessions');
  const id = '74a01bc6-880f-4efb-aeb7-b48601c8ef01';
  const url = 'https://checkout.stripe.com/c/pay/cs_live_syntheticSessionOnly#test';
  const headers = {'content-type': 'application/json'};
  test('only the two Enterprise plans offer a sales email and only six tiers take a card', () {
    final contacts = <String>[];
    var paid = 0;
    for (final p in productPlans.values) {
      for (final t in p.tiers) {
        if (enterpriseContact(t.name)) contacts.add(p.slug);
        final cents = monthlyPlanCents[p.slug]?[t.name];
        if (cents != null) {
          expect(enterpriseContact(t.name), isFalse);
          expect(t.price.replaceAll(',', ''), '\$${cents ~/ 100}');
          expect(p.basis, PlanBasis.reference);
          paid++;
        }
      }
    }
    expect(contacts, ['appforge', 'marketing']);
    expect(paid, 6);
  });

  if (sandboxCheckout) return;
  test('an approved plan goes directly to the matching hosted session', () async {
    for (final p in monthlyPlanCents.entries) {
      for (final t in p.value.entries) {
        final client = MockClient((request) async {
          final fields = {'slug': p.key, 'tier': t.key, 'requestId': id};
          expect(request.method, 'POST');
          expect(jsonDecode(request.body), fields);
          return http.Response(jsonEncode({...fields, 'currency': 'usd', 'unitAmount': t.value,
            'testMode': false, 'url': url}), 200, headers: headers);
        });
        addTearDown(client.close);
        expect(await planPaymentUrl(client, api, p.key, t.key, id), Uri.parse(url));
      }
    }
  });

  test('sign-in and duplicate orders never open checkout or report a new charge', () async {
    for (final entry in {401: PlanBlock.signedOut, 409: PlanBlock.existingOrder}.entries) {
      final client = MockClient((_) async => http.Response('{}', entry.key));
      addTearDown(client.close);
      await expectLater(planPaymentUrl(client, api, 'marketing', 'Starter', id),
          throwsA(equals(entry.value)));
    }
  });

  test('closed, unverified and mismatched sessions cannot open checkout', () async {
    final closed = MockClient((_) async => http.Response('{}', 503));
    addTearDown(closed.close);
    expect(await planPaymentUrl(closed, api, 'appforge', 'Starter', id), isNull);
    for (final patch in [
      {'url': 'mailto:example@example.invalid'}, {'testMode': true}, {'unitAmount': 1},
      {'tier': 'Builder'}, {'requestId': 'other'}, {'currency': 'nzd'},
      {'url': url.replaceFirst('cs_live_', 'cs_test_')},
      {'url': url.replaceFirst('stripe.com', 'stripe.com.invalid')},
    ]) {
      final client = MockClient((_) async => http.Response(jsonEncode({
        'slug': 'appforge', 'tier': 'Starter', 'requestId': id, 'currency': 'usd',
        'unitAmount': 7900, 'testMode': false, 'url': url, ...patch,
      }), 200, headers: headers));
      addTearDown(client.close);
      await expectLater(planPaymentUrl(client, api, 'appforge', 'Starter', id), throwsFormatException);
    }
  });
}
