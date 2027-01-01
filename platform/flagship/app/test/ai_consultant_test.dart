import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:trillionai_flagship/ai_consultant.dart';
import 'package:trillionai_flagship/content.dart' show publicEmail, purchaseSupportEmail;
import 'package:trillionai_flagship/hero.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';

const _slot = {
  'id': 'test-morning',
  'start': '2037-06-01T10:00:00.000Z',
  'end': '2037-06-01T10:30:00.000Z',
};
const _receipt = '0e93f54c-e4cd-4391-b72c-97ae6153000f';
const _ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';
const _booking = {..._slot, 'mode': 'test', 'receipt': _receipt, 'ics': _ics};

http.Response _ok(Object data) => http.Response.bytes(utf8.encode(jsonEncode(data)), 200);

Finder _key(String key) => find.byKey(ValueKey(key));

Future<void> _press(WidgetTester tester, Finder button) async {
  await tester.ensureVisible(button);
  await tester.pumpAndSettle();
  await tester.tap(button);
  await tester.pumpAndSettle();
}

Future<void> _open(WidgetTester tester, MockClient client, {bool es = false}) async {
  addTearDown(client.close);
  await tester.binding.setSurfaceSize(const Size(320, 720));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final locale = LocaleController(initialCode: es ? 'es' : 'en');
  addTearDown(locale.dispose);
  await tester.pumpWidget(LocaleScope(
    controller: locale,
    child: MaterialApp(home: Scaffold(body: Builder(
      builder: (context) => TextButton(
        onPressed: () => showAIConsultant(context, client: client),
        child: const Text('Open'),
      ),
    ))),
  ));
  await _press(tester, find.text('Open'));
}

Future<void> _form(WidgetTester tester) async {
  await _press(tester, find.text('Book consultation'));
  expect(find.textContaining('UTC'), findsOneWidget);
  expect(find.textContaining('Test calendar.'), findsOneWidget);
  await _press(tester, _key('slot-test-morning'));
  await tester.enterText(_key('booking-name'), 'Test Visitor');
  await tester.enterText(_key('booking-email'), 'visitor@example.invalid');
  await tester.pumpAndSettle();
}

void main() {
  for (final es in [false, true]) {
    final code = es ? 'es' : 'en';
    testWidgets('blank $code questions return focus to the field without sending',
        (tester) async {
      final calls = <String>[];
      await _open(tester, MockClient((request) async {
        calls.add(request.url.path);
        return _ok({'context': 'web', 'action': 'none', 'reply': 'OK'});
      }), es: es);
      final field = _key('ai-message');
      final send = find.text(es ? 'Enviar mensaje' : 'Send message');
      final warning = find.text(es ? 'Escriba una pregunta.' : 'Enter a question.');
      await tester.enterText(field, '   ');
      await _press(tester, send);
      expect(warning, findsOneWidget);
      expect(tester.widget<TextField>(field).focusNode!.hasFocus, isTrue);
      expect(calls, isEmpty);
      await tester.enterText(field, es ? 'Hola' : 'Hello');
      await tester.pumpAndSettle();
      expect(warning, findsNothing);
      await _press(tester, send);
      expect(calls, ['/api/v1/consultation/chat']);
      expect(tester.takeException(), isNull);
    });

    testWidgets('leaving $code booking clears personal details and restores keyboard access',
        (tester) async {
      final calls = <String>[];
      await _open(tester, MockClient((request) async {
        calls.add('${request.method} ${request.url.path}');
        return _ok({'mode': 'test', 'slots': [_slot]});
      }), es: es);
      final booking = find.text(es ? 'Reservar consulta' : 'Book consultation');
      final slot = _key('slot-test-morning');
      await _press(tester, booking);
      await _press(tester, slot);
      await tester.enterText(_key('booking-name'), 'Test Visitor');
      await tester.enterText(_key('booking-email'), 'visitor@example.invalid');
      await _press(tester, _key('booking-consent'));
      await _press(tester, find.text(es ? 'Volver al chat' : 'Back to chat'));
      expect(booking.hitTestable(), findsOneWidget);
      expect(Focus.of(tester.element(booking)).hasFocus, isTrue);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      await _press(tester, slot);
      for (final key in ['booking-name', 'booking-email']) {
        expect(tester.widget<TextFormField>(_key(key)).controller!.text, isEmpty);
      }
      expect(tester.widget<CheckboxListTile>(_key('booking-consent')).value, isFalse);
      expect(tester.widget<FilledButton>(_key('confirm-booking')).onPressed, isNull);
      expect(calls, ['GET /api/v1/consultation/slots', 'GET /api/v1/consultation/slots']);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('the copyable contact follows the current topic only', (tester) async {
    await _open(tester, MockClient((request) async {
      final data = jsonDecode(request.body) as Map<String, dynamic>;
      return data['message'] == 'My download failed'
          ? _ok({'context': 'order-help', 'action': 'human', 'reply': 'Contact support.'})
          : _ok({'context': 'website-development', 'action': 'none', 'reply': 'Which pages?'});
    }));
    expect(find.text(publicEmail), findsOneWidget);
    await tester.enterText(_key('ai-message'), 'My download failed');
    await _press(tester, find.text('Send message'));
    expect(find.text(purchaseSupportEmail), findsOneWidget);
    expect(find.text(publicEmail), findsNothing);
    expect(find.text('Copy support email'), findsOneWidget);
    expect(find.text('Copy email'), findsNothing);
    await tester.enterText(_key('ai-message'), 'A new website');
    await _press(tester, find.text('Send message'));
    expect(find.text(publicEmail), findsOneWidget);
    expect(find.text(purchaseSupportEmail), findsNothing);
    expect(find.text('Copy email'), findsOneWidget);
    expect(find.text('Copy support email'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('hero opens the consultant without replacing the other actions', (tester) async {
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: SingleChildScrollView(
      child: HeroPanel(onExplore: () {}, onBuild: () {}, onProduct: (_) {}),
    ))));
    expect(find.text('Build My Business'), findsOneWidget);
    expect(find.text('Explore the Ecosystem'), findsOneWidget);
    await _press(tester, find.text('Talk to Our AI'));
    expect(find.text('Your question'), findsOneWidget);
    await _press(tester, find.byTooltip('Close'));
    expect(find.byType(AIConsultant), findsNothing);
  });

  testWidgets('Spanish chat sends only the latest message and context, then clears on close',
      (tester) async {
    final requests = <Object>[];
    await _open(tester, MockClient((request) async {
      requests.add(jsonDecode(request.body) as Object);
      return _ok({'reply': 'Consulte al equipo.', 'context': 'web', 'action': 'human'});
    }), es: true);
    expect(requests, isEmpty);
    for (final question in ['Hola', 'Otra pregunta']) {
      await tester.enterText(_key('ai-message'), question);
      await _press(tester, find.text('Enviar mensaje'));
    }
    expect(requests, [
      {'locale': 'es', 'message': 'Hola'},
      {'locale': 'es', 'message': 'Otra pregunta', 'context': 'web'},
    ]);
    expect(find.text(publicEmail), findsOneWidget);
    expect(find.text('Consulte al equipo.'), findsNWidgets(2));
    await _press(tester, find.byTooltip('Cerrar'));
    await _press(tester, find.text('Open'));
    expect(find.text('Hola'), findsNothing);
    expect(find.text('Consulte al equipo.'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('booking intent reads times only and missing calendars offer email', (tester) async {
    final calls = <String>[];
    await _open(tester, MockClient((request) async {
      calls.add('${request.method} ${request.url.path}');
      if (calls.length == 1) {
        return _ok({'reply': 'Check the calendar.', 'action': 'book', 'context': 'book'});
      }
      if (calls.length == 2) return http.Response('', 503);
      return _ok({'mode': 'test', 'slots': []});
    }));
    await tester.enterText(_key('ai-message'), 'Book a consultation');
    await _press(tester, find.text('Send message'));
    expect(find.textContaining('The calendar is unavailable.'), findsOneWidget);
    expect(find.text(publicEmail), findsOneWidget);
    await _press(tester, find.text('Refresh times'));
    expect(find.textContaining('No times are available.'), findsOneWidget);
    expect(calls, [
      'POST /api/v1/consultation/chat',
      'GET /api/v1/consultation/slots',
      'GET /api/v1/consultation/slots',
    ]);
    expect(_key('confirm-booking'), findsNothing);
  });

  testWidgets('test booking requires consent and a fictional email, and retries identical data',
      (tester) async {
    final bodies = <String>[];
    final first = Completer<http.Response>();
    await _open(tester, MockClient((request) async {
      if (request.url.path.endsWith('/slots')) {
        return _ok({'mode': 'test', 'slots': [_slot]});
      }
      bodies.add(request.body);
      if (bodies.length == 1) return first.future;
      if (bodies.length == 2) return _ok({..._booking, 'receipt': 'invalid'});
      if (bodies.length == 3) return _ok({..._booking, 'id': 'other-slot'});
      return _ok({..._booking, 'confirmation': 'local'});
    }));
    await _form(tester);
    final confirm = _key('confirm-booking');
    expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
    await _press(tester, _key('booking-consent'));
    for (final bad in ['team@example.invalid', 'other@example.org']) {
      await tester.enterText(_key('booking-email'), bad);
      await _press(tester, confirm);
      expect(find.textContaining('Enter a test address'), findsOneWidget);
      expect(bodies, isEmpty);
    }
    await tester.enterText(_key('booking-email'), 'visitor@example.invalid');
    await tester.ensureVisible(confirm);
    await tester.pumpAndSettle();
    final submit = tester.widget<FilledButton>(confirm).onPressed!;
    submit();
    submit();
    await tester.pump();
    expect(bodies, hasLength(1));
    expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
    first.complete(http.Response('', 503));
    await tester.pumpAndSettle();
    for (var i = 0; i < 3; i++) {
      expect(find.textContaining('Booking unconfirmed.'), findsOneWidget);
      expect(find.text('Test booking recorded.'), findsNothing);
      await _press(tester, find.text('Retry confirmation'));
    }
    expect(bodies, hasLength(4));
    expect(bodies, everyElement(bodies.first));
    final body = jsonDecode(bodies.first) as Map<String, dynamic>;
    expect(body['requestId'], matches(RegExp(
        r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
    expect(body, {
      'slotId': 'test-morning', 'requestId': body['requestId'],
      'email': 'visitor@example.invalid', 'name': 'Test Visitor', 'consent': true,
    });
    expect(find.text(_receipt), findsOneWidget);
    expect(find.bySemanticsLabel(_receipt), findsOneWidget);
    expect(find.text('Test booking recorded.'), findsOneWidget);
    expect(find.text('Confirmation saved to the test inbox. No email was sent externally.'), findsOneWidget);
    expect(find.text('Copy reference'), findsOneWidget);
    await _press(tester, find.text('Download calendar file (.ics)'));
    expect(find.text(_ics), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('an unavailable time cannot be confirmed again without new consent', (tester) async {
    var posts = 0;
    await _open(tester, MockClient((request) async {
      if (request.method == 'GET') return _ok({'mode': 'test', 'slots': [_slot]});
      posts++;
      return http.Response('{"error":"unavailable"}', 409);
    }));
    await _form(tester);
    await _press(tester, _key('booking-consent'));
    await _press(tester, _key('confirm-booking'));
    expect(find.textContaining('That time is no longer available.'), findsOneWidget);
    expect(_key('confirm-booking'), findsNothing);
    await _press(tester, find.text('Refresh times'));
    await _press(tester, _key('slot-test-morning'));
    expect(tester.widget<CheckboxListTile>(_key('booking-consent')).value, isFalse);
    expect(posts, 1);
  });
}
