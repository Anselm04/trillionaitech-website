import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/main.dart';
import 'package:trillionai_flagship/router.dart';

void main() {
  testWidgets('cold product link opens without a premature scroll reset',
      (WidgetTester tester) async {
    final dispatcher = tester.binding.platformDispatcher;
    dispatcher.defaultRouteNameTestValue = '/products/appforge';
    addTearDown(dispatcher.clearDefaultRouteNameTestValue);

    await tester.pumpWidget(const FlagshipApp());
    for (int frame = 0; frame < 10; frame++) {
      await tester.pump(const Duration(milliseconds: 50));
    }

    expect(tester.takeException(), isNull);
    final SiteShell shell = tester.widget<SiteShell>(find.byType(SiteShell));
    expect(shell.current, '/products/appforge');
    expect(find.text('Register interest'), findsWidgets);
  });
}
