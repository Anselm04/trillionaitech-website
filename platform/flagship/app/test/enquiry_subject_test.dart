import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/screens.dart';

void main() {
  test('each product, service and general enquiry has its own accepted ID', () {
    final contract = jsonDecode(File('../enquiry-subjects.json').readAsStringSync())
        as Map<String, dynamic>;
    final ids = [
      for (final product in products) product.slug,
      for (final service in services) service.enquirySubject,
      'not-sure',
    ];
    expect(ids, hasLength(18));
    expect(ids.toSet(), hasLength(ids.length));
    expect(contract['subjects'], unorderedEquals(ids));
  });

  testWidgets('the two marketing URLs send different subjects to the form',
      (tester) async {
    final recorded = <String>[];
    Future<void> enquire(String subject, String name) async {
      recorded.add(subject);
    }

    Future<void> openAndTap(String path, String label) async {
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: screenFor(path, (_) {}, enquire)),
        ),
      ));
      await tester.pumpAndSettle();
      final action = find.text(label);
      await tester.ensureVisible(action);
      await tester.pumpAndSettle();
      await tester.tap(action);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }

    await openAndTap('/products/marketing', 'Register interest');
    await openAndTap('/services/marketing', 'Discuss this service');
    expect(recorded, ['marketing', 'service-marketing']);
  });
}
