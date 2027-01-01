import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/home_product_card.dart';

void main() {
  testWidgets('each product can be explored while enquiries are closed', (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 800));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    expect(products, hasLength(9));
    for (final product in products) {
      String? visited;
      await tester.pumpWidget(MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(2)),
          child: Scaffold(body: SingleChildScrollView(
            child: HomeProductCard(
              slug: product.slug,
              name: product.name,
              stage: product.stage,
              tagline: product.tagline,
              onView: () => visited = product.slug,
              onInterest: null,
            ),
          )),
        ),
      ));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: product.slug);
      expect(find.text('Register interest'), findsNothing);
      expect(find.text(product.stageLabel), findsOneWidget);
      final view = find.byKey(ValueKey('view-${product.slug}'));
      expect(view, findsOneWidget);
      await tester.ensureVisible(view);
      await tester.pumpAndSettle();
      await tester.tap(view);
      expect(visited, product.slug);
    }
  });
}
