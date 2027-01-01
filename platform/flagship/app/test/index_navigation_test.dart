import 'dart:ui' show SemanticsAction;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/router.dart';
import 'package:trillionai_flagship/screens.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';

void main() {
  test('direct and hash links with query parameters select the same service', () async {
    const parser = PathInformationParser();
    for (final path in ['/services/website-development/?source=menu',
        '/#/services/website-development?source=menu']) {
      expect(await parser.parseRouteInformation(RouteInformation(uri: Uri.parse(path))),
          '/services/website-development');
    }
  });

  testWidgets('each product card names and opens its own destination', (tester) async {
    final semantics = tester.ensureSemantics();
    addTearDown(semantics.dispose);
    final locale = LocaleController(initialCode: 'en', save: (_) async => true);
    addTearDown(locale.dispose);
    final visited = <String>[];
    await tester.pumpWidget(LocaleScope(controller: locale, child: MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: ProductsScreen(go: visited.add))),
    )));
    for (final product in products) {
      final name = find.text(product.name);
      await tester.ensureVisible(name);
      await tester.pumpAndSettle();
      final node = tester.getSemantics(name);
      expect(node.flagsCollection.isButton, isTrue);
      expect(node.getSemanticsData().hasAction(SemanticsAction.tap), isTrue);
      expect(node.label, contains('View ${product.name}'));
      await tester.tap(name);
      await tester.pumpAndSettle();
      expect(visited.last, product.path);
    }
    expect(visited, products.map((p) => p.path));
    expect(tester.takeException(), isNull);
  });
}
