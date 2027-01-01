import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:trillionai_flagship/main.dart' show Enquiry;

void main() {
  testWidgets('uncertain responses retain the ID and only an explicit conflict replaces it', (tester) async {
    const receipt = 'f82ac0c3-2f57-4634-9f58-e5521605b260';
    final ids = <String>[];
    final client = MockClient((request) async {
      ids.add(jsonDecode(request.body)['requestId'] as String);
      return switch (ids.length) {
        1 => http.Response('{"status":"recorded","receipt":"invalid"}', 202),
        2 => http.Response('{"error":"unconfirmed"}', 503),
        3 => http.Response('{"error":"idempotency_conflict"}', 409),
        _ => http.Response('{"status":"recorded","receipt":"$receipt"}', 202),
      };
    });
    addTearDown(client.close);
    await tester.binding.setSurfaceSize(const Size(750, 950));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: Builder(
      builder: (context) => TextButton(
        onPressed: () => showDialog<void>(context: context,
          builder: (_) => Enquiry('appforge', 'AppForge', client: client)),
        child: const Text('Test form'),
      ),
    ))));
    await tester.tap(find.text('Test form'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'visitor@example.invalid');
    await tester.enterText(find.byType(TextField).last, 'Fictional website brief');
    await tester.tap(find.byKey(const ValueKey('reply-consent')));
    await tester.pumpAndSettle();
    for (var i = 0; i < 4; i++) {
      await tester.tap(find.text('Record enquiry'));
      await tester.pumpAndSettle();
      expect(ids, hasLength(i + 1));
      if (i < 3) {
        expect(find.byType(Enquiry), findsOneWidget);
        expect(find.byType(SnackBar), findsNothing);
      }
    }
    expect(ids.take(3), everyElement(ids.first));
    expect(ids.last, isNot(ids.first));
    expect(find.byType(Enquiry), findsNothing);
    expect(find.textContaining(receipt), findsOneWidget);
  });
}
