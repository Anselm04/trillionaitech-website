import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/appearance.dart';
import 'package:trillionai_flagship/appearance_store.dart';
import 'package:trillionai_flagship/hero.dart';

/// The site opens light, whatever the device is set to.
///
/// These pin the first-visit default, the opt-in dark appearance and the
/// daylight hero itself, so a later change cannot quietly bring the dark
/// canvas back as the opening screen.
class _MemoryStore implements AppearanceStore {
  _MemoryStore();

  String? value;

  @override
  String? read() => value;

  @override
  void write(String next) => value = next;
}

Widget _hero({ThemeData? theme}) => MaterialApp(
      theme: theme,
      home: Scaffold(
        body: SingleChildScrollView(
          child: HeroPanel(
            onExplore: () {},
            onBuild: () {},
            onProduct: (String slug) {},
          ),
        ),
      ),
    );

void main() {
  test('the site opens in the light appearance', () {
    final AppearanceController controller =
        AppearanceController(store: _MemoryStore());
    expect(controller.load(), Appearance.light);
    expect(controller.isDark, isFalse);
  });

  test('the default toggles to dark and back, remembering each choice', () {
    final _MemoryStore store = _MemoryStore();
    final AppearanceController controller = AppearanceController(store: store);
    controller.load();

    controller.toggle();
    expect(controller.value, Appearance.dark);
    expect(store.value, 'dark');

    controller.toggle();
    expect(controller.value, Appearance.light);
    expect(store.value, 'light');
  });

  testWidgets('the hero paints the daylight canvas by default', (tester) async {
    await tester.pumpWidget(_hero());
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final Iterable<ColoredBox> boxes =
        tester.widgetList<ColoredBox>(find.byType(ColoredBox));
    expect(
      boxes.any((ColoredBox box) => box.color == const Color(0xFFFBF6EC)),
      isTrue,
      reason: 'the hero should sit on the warm ivory daylight canvas',
    );

    final Text headline =
        tester.widget<Text>(find.text('Any business.\nEvery ambition.'));
    expect(headline.style?.color, const Color(0xFF0E1F33));
  });

  testWidgets('the hero follows the dark appearance when it is chosen',
      (tester) async {
    await tester.pumpWidget(_hero(theme: ThemeData.dark()));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final Iterable<ColoredBox> boxes =
        tester.widgetList<ColoredBox>(find.byType(ColoredBox));
    expect(
      boxes.any((ColoredBox box) => box.color == const Color(0xFF061121)),
      isTrue,
      reason: 'the chosen dark appearance keeps the midnight navy canvas',
    );

    final Text headline =
        tester.widget<Text>(find.text('Any business.\nEvery ambition.'));
    expect(headline.style?.color, Colors.white);
  });

  testWidgets('narrow copy has a translucent ivory surface below the ridge',
      (tester) async {
    await tester.pumpWidget(_hero());
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final Iterable<Container> containers =
        tester.widgetList<Container>(find.byType(Container));
    expect(
      containers.any((Container c) {
        final Decoration? decoration = c.decoration;
        return decoration is BoxDecoration &&
            decoration.color == const Color(0xCEFBF6EC);
      }),
      isTrue,
      reason: 'phones need a full-width ivory scrim behind the hero copy',
    );
  });

  testWidgets('the daylight core tile keeps light text on deep gold',
      (tester) async {
    await tester.pumpWidget(_hero());
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final Material core = tester.widget<Material>(
      find
          .ancestor(
            of: find.byKey(const ValueKey('hero-tile-')),
            matching: find.byType(Material),
          )
          .first,
    );
    expect(core.color, const Color(0xFF72500F));
  });
}
