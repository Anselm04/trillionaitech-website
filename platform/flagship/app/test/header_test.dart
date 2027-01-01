import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/main.dart';

void main() {
  testWidgets('Brand wraps at tablet and accessible text sizes', (tester) async {
    for(final width in [320.0, 390.0, 768.0, 1024.0, 1440.0]){
      for(final scale in [1.0, 2.0]){
        await tester.binding.setSurfaceSize(Size(width, 900));
        await tester.pumpWidget(MaterialApp(home:MediaQuery(
          data:MediaQueryData(size:Size(width,900),textScaler:TextScaler.linear(scale)),
          child:const Scaffold(body:Padding(padding:EdgeInsets.all(24),child:BrandBar())))));
        expect(tester.takeException(),isNull);
        expect(find.textContaining('NEW ZEALAND'),findsOneWidget);
        expect(find.textContaining('Create.'),width>=1024 && scale==1?findsOneWidget:findsNothing);
      }
    }
    await tester.binding.setSurfaceSize(null);
  });
  test('Request IDs match the API contract',(){
    expect(freshId(),matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
  });
}
