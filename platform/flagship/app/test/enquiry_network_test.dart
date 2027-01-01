import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:trillionai_flagship/main.dart' show Enquiry;

const receipt = 'f82ac0c3-2f57-4634-9f58-e5521605b260';

Future<void> openForm(WidgetTester tester, http.Client client) async {
  await tester.binding.setSurfaceSize(const Size(750, 950));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(MaterialApp(
    home: Scaffold(
      body: Builder(
        builder: (context) => TextButton(
          onPressed: () => showDialog<void>(
            context: context,
            builder: (_) => Enquiry('appforge', 'AppForge', client: client),
          ),
          child: const Text('Test form'),
        ),
      ),
    ),
  ));
  await tester.tap(find.text('Test form'));
  await tester.pumpAndSettle();
  await tester.enterText(find.byType(TextField).first, 'visitor@example.invalid');
  await tester.enterText(find.byType(TextField).last, 'Fictional website brief');
  await tester.tap(find.byKey(const ValueKey('reply-consent')));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('marketing never authorises a reply and changing it needs a new request',
      (tester) async {
    final bodies = <Map<String, dynamic>>[];
    final client = MockClient((request) async {
      bodies.add(jsonDecode(request.body) as Map<String, dynamic>);
      return http.Response('', 503);
    });
    addTearDown(client.close);
    await openForm(tester, client);
    final reply = find.byKey(const ValueKey('reply-consent'));
    final updates = find.byKey(const ValueKey('marketing-consent'));
    final record = find.byType(FilledButton);
    expect(tester.widget<CheckboxListTile>(updates).value, isFalse);
    await tester.tap(record);
    await tester.pumpAndSettle();
    expect(bodies.single['marketing'], isFalse);
    await tester.tap(reply);
    await tester.pumpAndSettle();
    await tester.tap(updates);
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(record).onPressed, isNull);
    expect(bodies, hasLength(1));
    await tester.tap(reply);
    await tester.pumpAndSettle();
    for (var i = 0; i < 2; i++) {
      await tester.tap(record);
      await tester.pumpAndSettle();
    }
    expect(bodies.map((b) => b['reply']), everyElement(isTrue));
    expect(bodies.map((b) => b['marketing']), [false, true, true]);
    expect(bodies[0]['requestId'], isNot(bodies[1]['requestId']));
    expect(bodies[1], bodies[2]);
  });

  testWidgets('a timed-out POST retries with the original ID even after a late response',
      (tester) async {
    final requests = <String>[];
    final late = Completer<http.Response>();
    final client = MockClient((request) async {
      requests.add(request.body);
      if (requests.length == 1) return late.future;
      return http.Response('{"status":"recorded","receipt":"$receipt"}', 202);
    });
    addTearDown(client.close);
    await openForm(tester, client);
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    for (final box in tester.widgetList<Checkbox>(find.byType(Checkbox))) {
      expect(box.onChanged, isNull);
    }
    await tester.pump(const Duration(seconds: 13));
    await tester.pumpAndSettle();
    expect(find.textContaining('Connection interrupted'), findsOneWidget);
    late.complete(http.Response('{"status":"recorded","receipt":"$receipt"}', 202));
    await tester.pumpAndSettle();
    expect(find.byType(SnackBar), findsNothing);
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(requests, hasLength(2));
    expect(requests.last, requests.first);
    expect(find.textContaining(receipt), findsOneWidget);
  });

  testWidgets('an oversized Unicode brief stays editable without a POST',
      (tester) async {
    var posts = 0;
    final client = MockClient((request) async {
      posts++;
      return http.Response('', 413);
    });
    addTearDown(client.close);
    await openForm(tester, client);
    final text = '👨‍👩‍👧‍👦' * 200;
    await tester.enterText(find.byType(TextField).last, text);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Record enquiry'));
    await tester.pumpAndSettle();
    expect(posts, 0);
    expect(find.textContaining('Shorten your brief'), findsOneWidget);
    expect(tester.widget<TextField>(find.byType(TextField).last).controller!.text, text);
    await tester.enterText(find.byType(TextField).last, 'Shortened example brief');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Record enquiry'));
    await tester.pumpAndSettle();
    expect(posts, 1);
    expect(find.textContaining('Shorten your brief'), findsOneWidget);
  });

  testWidgets('an interrupted response keeps the request id for an unchanged retry', (tester) async {
    final ids = <String>[];
    final client = MockClient((request) async {
      ids.add(jsonDecode(request.body)['requestId'] as String);
      if (ids.length == 1) {
        throw http.ClientException('Connection closed before full header was received', request.url);
      }
      return http.Response('{"status":"recorded","receipt":"$receipt"}', 202);
    });
    addTearDown(client.close);
    await openForm(tester, client);

    await tester.tap(find.text('Record enquiry'));
    await tester.pumpAndSettle();
    expect(ids, hasLength(1));
    expect(find.byType(Enquiry), findsOneWidget);
    expect(find.textContaining('Connection interrupted'), findsOneWidget);

    await tester.tap(find.text('Record enquiry'));
    await tester.pumpAndSettle();
    expect(ids, hasLength(2));
    expect(ids[1], ids[0]);
    expect(find.byType(Enquiry), findsNothing);
    expect(find.textContaining(receipt), findsOneWidget);
  });

  testWidgets('editing the brief after an uncertain outcome sends a fresh request id', (tester) async {
    final ids = <String>[];
    final client = MockClient((request) async {
      ids.add(jsonDecode(request.body)['requestId'] as String);
      return http.Response('{"error":"unconfirmed"}', 503);
    });
    addTearDown(client.close);
    await openForm(tester, client);

    await tester.tap(find.text('Record enquiry'));
    await tester.pumpAndSettle();
    expect(ids, hasLength(1));
    expect(find.byType(Enquiry), findsOneWidget);

    await tester.enterText(find.byType(TextField).last, 'Fictional website brief, revised after the interruption');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Record enquiry'));
    await tester.pumpAndSettle();

    expect(ids, hasLength(2));
    expect(ids[1], isNot(ids[0]));
  });

  testWidgets('rapid presses while a response is pending send only one request', (tester) async {
    final ids = <String>[];
    final pending = Completer<http.Response>();
    final client = MockClient((request) async {
      ids.add(jsonDecode(request.body)['requestId'] as String);
      return pending.future;
    });
    addTearDown(client.close);
    await openForm(tester, client);

    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    expect(ids, hasLength(1));
    expect(find.text('Recording…'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byType(Enquiry), findsOneWidget);
    expect(find.text('Recording…'), findsOneWidget);

    for (var i = 0; i < 3; i++) {
      await tester.tap(find.byType(FilledButton), warnIfMissed: false);
      await tester.pump();
    }
    expect(ids, hasLength(1));

    pending.complete(http.Response('{"status":"recorded","receipt":"$receipt"}', 202));
    await tester.pumpAndSettle();

    expect(ids, hasLength(1));
    expect(find.byType(Enquiry), findsNothing);
    expect(find.textContaining(receipt), findsOneWidget);
  });
}
