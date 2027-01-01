import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/service_finder.dart';

void main() {
  testWidgets('every goal opens its service, reset clears it and unsure opens Contact', (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final routes = <String>[];
    await tester.pumpWidget(MaterialApp(home: Scaffold(
      body: SingleChildScrollView(child: ServiceFinder(go: routes.add)),
    )));
    Future<void> press(Finder control) async {
      await tester.ensureVisible(control);
      await tester.pumpAndSettle();
      await tester.tap(control);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }
    expect(services, hasLength(8));
    for (final service in services) {
      await press(find.byKey(ValueKey('goal-${service.slug}')));
      expect(find.text(service.summary), findsOneWidget);
      await press(find.text('Open this service'));
      expect(routes.single, service.path);
      routes.clear();
      await press(find.text('Reset'));
      expect(find.text('Open this service'), findsNothing);
      expect(routes, isEmpty);
    }
    await press(find.text('Not sure yet'));
    expect(routes.single, '/contact');
  });
}
