import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/home_product_card.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/product_plans.dart';
import 'package:trillionai_flagship/test_checkout.dart';
import 'package:trillionai_flagship/screens.dart';

Widget _host(Widget child, {LocaleController? controller, double textScale = 1.0}) {
  return LocaleScope(
    controller: controller ?? LocaleController(),
    child: MaterialApp(
      builder: (context, navigator) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(textScale)),
        child: navigator!,
      ),
      home: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  );
}

Future<void> _noEnquiry(String slug, String name) async {}

void main() {
  test('every catalogue product has tiers with prices and allowances', () {
    expect(products.length, 9);
    expect(productPlans.length, 9);
    for (final Product p in products) {
      final ProductPlans? plans = productPlans[p.slug];
      expect(plans, isNotNull, reason: p.slug);
      expect(plans!.tiers.length, greaterThanOrEqualTo(3), reason: p.slug);
      for (final PlanTier t in plans.tiers) {
        expect(t.name.trim(), isNotEmpty, reason: p.slug);
        expect(t.price, contains(r'$'), reason: '${p.slug} ${t.name}');
        expect(t.allowanceEn.trim(), isNotEmpty, reason: '${p.slug} ${t.name}');
        expect(t.allowanceEs.trim(), isNotEmpty, reason: '${p.slug} ${t.name}');
        expect(t.bestForEn.trim(), isNotEmpty, reason: '${p.slug} ${t.name}');
        expect(t.bestForEs.trim(), isNotEmpty, reason: '${p.slug} ${t.name}');
      }
    }
  });

  test('prices match the owner-approved figures and basis', () {
    List<String> prices(String slug) =>
        productPlans[slug]!.tiers.map((PlanTier t) => t.price).toList();

    expect(prices('appforge'), <String>[
      r'$0',
      r'$79',
      r'$249',
      r'$699',
      r'From $2,499',
    ]);
    expect(prices('marketing'), <String>[r'$149', r'$499', r'$1,499', r'$2,499']);
    expect(prices('manager'), <String>[r'$99', r'$299', r'$899']);
    expect(prices('testlab'), <String>[r'$149', r'$499', r'$1,499']);
    expect(prices('trillionengine'), <String>[r'$99', r'$349', r'$999']);
    expect(prices('audit'), <String>[r'$199', r'$699', r'$1,999']);
    expect(prices('observability'), <String>[r'$99', r'$349', r'$999']);
    expect(prices('education'), <String>[r'$79', r'$199', r'$599']);
    expect(prices('trillionos-security'), <String>[r'$99', r'$399', r'$999']);

    expect(productPlans['appforge']!.basis, PlanBasis.reference);
    expect(productPlans['marketing']!.basis, PlanBasis.reference);
    for (final String slug in <String>[
      'manager',
      'testlab',
      'trillionengine',
      'audit',
      'observability',
      'education',
      'trillionos-security',
    ]) {
      expect(productPlans[slug]!.basis, PlanBasis.indicative, reason: slug);
    }
  });

  testWidgets('home card shows a compact price summary and no buy action',
      (WidgetTester tester) async {
    await tester.pumpWidget(_host(HomeProductCard(
      slug: 'appforge',
      name: 'AppForge',
      tagline: 'Tell it what to build.',
      stage: 'in_development',
      onView: () {},
      onInterest: () {},
    )));
    await tester.pumpAndSettle();

    expect(find.text(r'Free · From US$79/mo · Reference'), findsOneWidget);
    expect(find.text('View plans'), findsOneWidget);
    expect(tester.widget<Text>(find.text('View plans')).semanticsLabel, 'View plans for AppForge');
    expect(find.byKey(const ValueKey<String>('view-appforge')), findsOneWidget);
    expect(find.textContaining('Buy'), findsNothing);
    expect(find.textContaining('Subscribe'), findsNothing);
    expect(find.textContaining('Checkout'), findsNothing);
    final tag = find.byKey(const ValueKey('price-appforge'));
    await tester.ensureVisible(tag);
    await tester.pumpAndSettle();
    await tester.tap(tag);
    await tester.pumpAndSettle();
    expect(find.byType(PlanComparisonDialog), findsOneWidget);
    expect(find.text('Choose plan'), findsNWidgets(5));
    final choose = find.byKey(const ValueKey('choose-appforge-Starter'));
    final label = find.descendant(of: choose, matching: find.text('Choose plan'));
    expect(tester.widget<Text>(label).semanticsLabel, r'Choose plan AppForge Starter, $79 USD per month');
    await tester.ensureVisible(choose);
    await tester.pumpAndSettle();
    await tester.tap(choose);
    await tester.pumpAndSettle();
    expect(find.text('AppForge · Starter'), findsOneWidget);
    expect(find.text('Ask about this plan'), findsNothing);
    expect(find.text('Contact Enterprise'), findsNothing);
    expect(find.text('Open email app'), findsNothing);
    if (sandboxCheckout) {
      expect(find.text('Continue to Stripe (test)'), findsOneWidget);
    } else {
      expect(find.textContaining('No charge has been made'), findsOneWidget);
      expect(find.text('Continue to Stripe (test)'), findsNothing);
    }
  });

  testWidgets('Enterprise keeps an explicit contact option without automatic email',
      (tester) async {
    await tester.pumpWidget(_host(const PlanComparisonButton(slug: 'appforge')));
    await tester.tap(find.text('See plans and prices'));
    await tester.pumpAndSettle();
    final option = find.byKey(const ValueKey('choose-appforge-Enterprise'));
    await tester.ensureVisible(option);
    await tester.pumpAndSettle();
    await tester.tap(option);
    await tester.pumpAndSettle();
    expect(find.text('Contact Enterprise'), findsOneWidget);
    expect(find.text('Open email app'), findsNothing);
    expect(find.text('Continue to Stripe (test)'), findsNothing);
  });

  testWidgets('product detail opens the full comparison with every tier',
      (WidgetTester tester) async {
    final Product product =
        products.firstWhere((Product p) => p.slug == 'appforge');
    await tester.pumpWidget(_host(ProductScreen(
      product: product,
      go: (String _) {},
      enquire: _noEnquiry,
    )));
    await tester.pumpAndSettle();

    expect(find.text('See plans and prices'), findsOneWidget);
    expect(find.textContaining('Buy'), findsNothing);

    final Finder trigger = find.byKey(const ValueKey<String>('plans-appforge'));
    await tester.ensureVisible(trigger);
    await tester.tap(trigger);
    await tester.pumpAndSettle();

    expect(find.text('Subscription options'), findsOneWidget);
    for (final PlanTier t in productPlans['appforge']!.tiers) {
      expect(find.text(t.name), findsWidgets, reason: t.name);
      expect(find.text(t.price), findsWidgets, reason: t.price);
      expect(find.text(t.allowanceEn), findsWidgets, reason: t.name);
      expect(find.text(t.bestForEn), findsWidgets, reason: t.name);
    }
    expect(find.text('Reference pricing · USD per month'), findsOneWidget);
    expect(find.text('Not for sale yet.'), findsOneWidget);
    expect(find.textContaining('No plan includes unrestricted usage.'),
        findsOneWidget);
    expect(find.textContaining('Planned AI options:'), findsOneWidget);
    expect(find.textContaining('No keys are collected here'), findsOneWidget);
  });

  testWidgets('Spanish labels the comparison and keeps the prices',
      (WidgetTester tester) async {
    final LocaleController controller = LocaleController();
    await controller.select('es');
    final Product product =
        products.firstWhere((Product p) => p.slug == 'marketing');
    await tester.pumpWidget(_host(
      ProductScreen(product: product, go: (String _) {}, enquire: _noEnquiry),
      controller: controller,
    ));
    await tester.pumpAndSettle();

    expect(find.text('Ver planes y precios'), findsOneWidget);
    final Finder trigger = find.byKey(const ValueKey<String>('plans-marketing'));
    await tester.ensureVisible(trigger);
    await tester.tap(trigger);
    await tester.pumpAndSettle();

    expect(find.text('Opciones de suscripción'), findsOneWidget);
    expect(find.text('Precio de referencia · USD al mes'), findsOneWidget);
    expect(find.text(r'$2,499'), findsWidgets);
    expect(find.text('Aún no está a la venta.'), findsOneWidget);
    expect(find.textContaining('Ningún plan incluye uso ilimitado.'),
        findsOneWidget);
    expect(find.textContaining('Opciones de IA previstas:'), findsOneWidget);
  });

  testWidgets('mobile 320px with large text does not overflow',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final Product product =
        products.firstWhere((Product p) => p.slug == 'trillionos-security');
    await tester.pumpWidget(_host(
      ProductScreen(product: product, go: (String _) {}, enquire: _noEnquiry),
      textScale: 2.0,
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final Finder trigger =
        find.byKey(const ValueKey<String>('plans-trillionos-security'));
    await tester.ensureVisible(trigger);
    await tester.tap(trigger);
    await tester.pumpAndSettle();

    expect(find.text('Subscription options'), findsOneWidget);
    expect(find.text('Indicative estimate · USD per month'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
