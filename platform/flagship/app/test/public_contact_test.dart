import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:trillionai_flagship/ai_consultant.dart';
import 'package:trillionai_flagship/contact_email.dart';
import 'package:trillionai_flagship/content.dart' show PublicMailbox, publicEmail;
import 'package:trillionai_flagship/main.dart';
import 'package:trillionai_flagship/router.dart';

Future<void> _press(WidgetTester tester, String label) async {
  final item = find.text(label);
  await tester.ensureVisible(item);
  await tester.pumpAndSettle();
  await tester.tap(item);
  await tester.pumpAndSettle();
}

void main() {
  test('hosted sites use email and loopback tests retain their calendar', () {
    for (final host in ['trillionaitech.com', 'www.trillionaitech.com', 'alias.invalid']) {
      expect(emailOnlyFor(Uri.parse('https://$host/#/contact')), isTrue);
    }
    for (final host in ['127.0.0.1', 'localhost', '[::1]']) {
      expect(emailOnlyFor(Uri.parse('http://$host:8080/')), isFalse);
    }
  });

  testWidgets('a mobile project brief stays selectable and out of the mail link',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 720));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const FlagshipApp(emailOnly: true));
    await tester.pump(const Duration(milliseconds: 100));
    final shell = tester.widget<SiteShell>(find.byType(SiteShell));
    const brief = 'Review this draft & keep it on this device.';
    unawaited(shell.reviewBrief!('service-marketing', 'Marketing', brief));
    await tester.pumpAndSettle();
    expect(find.byType(PublicEnquiry), findsOneWidget);
    expect(find.byType(Enquiry), findsNothing);
    final field = find.byKey(const ValueKey('email-brief'));
    expect(tester.widget<SelectableText>(field).data, brief);
    final address = tester.widget<ContactEmail>(find.descendant(
      of: find.byType(PublicEnquiry), matching: find.byType(ContactEmail),
    )).email;
    expect(PublicMailbox.forAddress(address)!.uri.toString(), 'mailto:$publicEmail');
    expect(find.text('Copy email'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await _press(tester, 'Close');
    expect(find.byType(PublicEnquiry), findsNothing);
    unawaited(shell.enquire('appforge', 'AppForge'));
    await tester.pumpAndSettle();
    expect(find.descendant(of: find.byType(PublicEnquiry),
        matching: find.text('AppForge')), findsOneWidget);
    expect(field, findsNothing);
    await _press(tester, 'Close');
  });

  testWidgets('manual and chat consultation requests never call a closed calendar',
      (tester) async {
    final requests = <http.Request>[];
    final client = MockClient((request) async {
      requests.add(request);
      return http.Response(jsonEncode({
        'reply': 'Please contact our team.',
        'action': 'book',
        'context': 'book',
      }), 200);
    });
    addTearDown(client.close);
    await tester.pumpWidget(MaterialApp(home: Scaffold(
      body: AIConsultant(client: client, emailOnly: true),
    )));
    expect(find.text('Book consultation'), findsNothing);
    await _press(tester, 'Request a consultation by email');
    expect(requests, isEmpty);
    expect(find.textContaining('time zone'), findsOneWidget);
    // The VM adapter has no URI launcher. Verify the actual recipient and copy fallback.
    expect(tester.widget<ContactEmail>(find.byType(ContactEmail)).email, publicEmail);
    expect(find.text('Copy email'), findsOneWidget);
    await tester.enterText(find.byKey(const ValueKey('ai-message')), 'Book a call');
    await _press(tester, 'Send message');
    expect(requests.single.url.path, '/api/v1/consultation/chat');
    expect(find.text('Please contact our team.'), findsOneWidget);
    expect(find.textContaining('time zone'), findsOneWidget);
    expect(find.textContaining('calendar is unavailable'), findsNothing);
    expect(tester.widget<ContactEmail>(find.byType(ContactEmail)).email, publicEmail);
  });
}
