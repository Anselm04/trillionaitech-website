import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:trillionai_flagship/test_checkout.dart';

void main() {
  final api = Uri.parse('https://example.invalid/api/v1/checkout/sessions');
  const good = 'https://checkout.stripe.com/c/pay/cs_test_example123#fixture';
  test('only an explicit test session can leave the reviewed plan', () async {
    final client = MockClient((request) async {
      expect(request.method, 'POST');
      expect(request.url, api);
      expect(jsonDecode(request.body), {'slug':'appforge','tier':'Starter','requestId':'fixture'});
      return http.Response(jsonEncode({'url':good,'testMode':true}),200,
          headers:{'content-type':'application/json'});
    });
    addTearDown(client.close);
    expect(await testCheckoutUrl(client, api, 'appforge','Starter','fixture'), Uri.parse(good));
    for (final tier in ['Free','Enterprise','unknown']) {
      expect(testPlanAllowed('appforge',tier),isFalse);
    }
    expect(testPlanAllowed('manager','Starter'),isFalse);
  });

  test('other hosts, credentials, live mode and live links are rejected', () async {
    for (final link in [
      good.replaceFirst('stripe.com','stripe.com.example.invalid'),
      good.replaceFirst('cs_test','cs_live'),
      good.replaceFirst('https:', 'http:'),
      good.replaceFirst('//','//user@'),
      good,
    ]) {
      final client = MockClient((_) async => http.Response(
          jsonEncode({'url':link,'testMode':link != good}),200,
          headers:{'content-type':'application/json'}));
      addTearDown(client.close);
      await expectLater(testCheckoutUrl(client,api,'marketing','Starter','fixture'),
          throwsFormatException);
    }
  });
}
