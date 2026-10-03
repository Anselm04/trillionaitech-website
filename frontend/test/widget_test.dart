import 'package:flutter_test/flutter_test.dart';
import 'package:trillionaitech_frontend/main.dart';

void main() {
  testWidgets('renders TrillionAi homepage', (tester) async {
    await tester.pumpWidget(const TrillionAiApp());

    expect(find.text('TRILLIONAI TECH'), findsOneWidget);
    expect(find.text('AI Business Starter Kit'), findsOneWidget);
    expect(find.text('30-Day AI Content & Marketing Planner'), findsOneWidget);
    expect(find.text('TrillionAi Digital Business Bundle'), findsOneWidget);
  });
}
