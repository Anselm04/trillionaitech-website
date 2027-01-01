import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/hero.dart';

void main() {
  testWidgets('Responsive original hero and product navigation', (tester) async {
    String? selected;
    var browse=0,build=0;
    for(final width in [320.0,390.0,768.0,1440.0]){
      for(final scale in [1.0,2.0]){
        await tester.binding.setSurfaceSize(Size(width,900));
        await tester.pumpWidget(MaterialApp(home:MediaQuery(
          data:MediaQueryData(size:Size(width,900),textScaler:TextScaler.linear(scale)),
          child:Scaffold(body:SingleChildScrollView(child:HeroPanel(
            onExplore:()=>browse++,onBuild:()=>build++,
            onProduct:(slug)=>selected=slug))))));
        await tester.pumpAndSettle();
        expect(tester.takeException(),isNull);
        expect(find.text('One intelligent ecosystem.'),findsOneWidget);
        for(final slug in productSlugs){
          expect(find.byKey(ValueKey('hero-tile-$slug')),findsOneWidget);
        }
      }
    }
    await tester.ensureVisible(find.text('Build My Business'));
    await tester.tap(find.text('Build My Business'));
    expect(build,1);
    await tester.ensureVisible(find.text('Explore the Ecosystem'));
    await tester.tap(find.text('Explore the Ecosystem'));
    expect(browse,1);
    await tester.ensureVisible(find.byKey(const ValueKey('hero-tile-appforge')));
    await tester.tap(find.byKey(const ValueKey('hero-tile-appforge')));
    expect(selected,'appforge');
    await tester.binding.setSurfaceSize(null);
  });
}
