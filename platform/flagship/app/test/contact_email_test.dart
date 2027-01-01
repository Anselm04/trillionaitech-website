import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/contact_email.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';

void main() {
  const address = 'website@example.invalid';
  test('email handoff accepts only the two published recipient-only links', () {
    expect(PublicMailbox.values.map((box) => box.uri.toString()), [
      'mailto:hello@trillionaitech.com',
      'mailto:support@trillionaitech.com',
    ]);
    for (final value in [
      address,
      ' $publicEmail',
      '$publicEmail?subject=Private',
      '$purchaseSupportEmail&body=Private',
      '$publicEmail,$purchaseSupportEmail',
      '$publicEmail\r\nBcc: $address',
      '$purchaseSupportEmail%0AContent-Type:text/plain',
    ]) {
      expect(PublicMailbox.forAddress(value), isNull, reason: value);
    }
  });

  for (final es in [false, true]) {
    final language = es ? 'es' : 'en';
    testWidgets('$language email opens only on request and keeps a copy fallback',
        (tester) async {
      final locale = LocaleController(initialCode: language);
      addTearDown(locale.dispose);
      final requests = <String>[];
      final copies = <String>[];
      final messenger = tester.binding.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          copies.add(call.arguments['text'] as String);
        }
        return null;
      });
      addTearDown(() => messenger.setMockMethodCallHandler(SystemChannels.platform, null));
      Future<void> show(String email) async {
        await tester.pumpWidget(LocaleScope(
          controller: locale,
          child: MaterialApp(home: Scaffold(body: SingleChildScrollView(
            child: ContactEmail(email: email, openEmail: (mailbox) {
              requests.add(mailbox.uri.toString());
              if (mailbox == PublicMailbox.purchases) throw StateError('No handler');
            }),
          ))),
        ));
        await tester.pumpAndSettle();
      }

      final fallback = find.textContaining(es ? 'Si no se abrió' : 'If no draft opened');
      await show(publicEmail);
      expect(find.textContaining(es ? 'Solo se incluye' : 'Only the address'), findsOneWidget);
      expect(requests, isEmpty);
      expect(fallback, findsNothing);
      await tester.tap(find.text(es ? 'Abrir la aplicación de correo' : 'Open email app'));
      await tester.pumpAndSettle();
      expect(requests, ['mailto:$publicEmail']);
      expect(fallback, findsOneWidget);
      expect(copies, isEmpty);

      await show(purchaseSupportEmail);
      expect(fallback, findsNothing);
      await tester.tap(find.text(es ? 'Abrir el correo para soporte' : 'Open email app for support'));
      await tester.pumpAndSettle();
      expect(fallback, findsOneWidget);
      expect(copies, isEmpty);
      await tester.tap(find.text(es ? 'Copiar correo de soporte' : 'Copy support email'));
      await tester.pumpAndSettle();
      expect(copies, [purchaseSupportEmail]);
      expect(fallback, findsNothing);
      await show(address);
      expect(find.byType(FilledButton), findsNothing);
      expect(requests, ['mailto:$publicEmail', 'mailto:$purchaseSupportEmail']);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('late clipboard completion keeps the newer email fallback', (tester) async {
    final copied = Completer<void>();
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') await copied.future;
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(SystemChannels.platform, null));
    await tester.pumpWidget(MaterialApp(home: Scaffold(
      body: ContactEmail(email: publicEmail, openEmail: (_) {}),
    )));
    await tester.tap(find.text('Copy email'));
    await tester.pump();
    await tester.tap(find.text('Open email app'));
    await tester.pump();
    expect(find.textContaining('If no draft opened'), findsOneWidget);
    copied.complete();
    await tester.pumpAndSettle();
    expect(find.textContaining('If no draft opened'), findsOneWidget);
    expect(find.textContaining('Copied '), findsNothing);
  });

  for (final allowed in [true, false]) {
    testWidgets('copy only on tap, clipboard allowed = $allowed', (tester) async {
      final writes = <String>[];
      final messenger = tester.binding.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          writes.add(call.arguments['text'] as String);
          if (!allowed) throw PlatformException(code: 'denied');
        }
        return null;
      });
      addTearDown(() => messenger.setMockMethodCallHandler(SystemChannels.platform, null));
      await tester.binding.setSurfaceSize(const Size(320, 640));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(const MaterialApp(home: Scaffold(
        body: SingleChildScrollView(child: ContactEmail(email: address)),
      )));
      await tester.pumpAndSettle();
      expect(writes, isEmpty);
      expect(find.byType(SelectableText), findsOneWidget);
      await tester.tap(find.text('Copy email'));
      await tester.pumpAndSettle();
      expect(writes, [address]);
      if (!allowed) expect(find.textContaining('Could not copy'), findsOneWidget);
      expect(tester.takeException(), isNull);
      expect(find.byType(SelectableText), findsOneWidget);
      expect(find.textContaining(RegExp('copied', caseSensitive: false)), allowed ? findsWidgets : findsNothing);
    });
  }
}
