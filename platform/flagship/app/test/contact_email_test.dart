import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/contact_email.dart';

void main() {
  const address = 'website@example.invalid';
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
