import 'dart:io';
import 'package:flutter/services.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/hero.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';

/// The hero is full-bleed: it is not wrapped in the 1200px reading column or
/// its 24px outer padding, so the alpine artwork runs edge to edge.
Widget _host(Widget child) => LocaleScope(
      controller: LocaleController(),
      child: MaterialApp(
        theme: ThemeData(fontFamily: 'HeroMetrics'),
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    );

Widget _hero() => HeroPanel(
      onExplore: () {},
      onBuild: () {},
      onProduct: (String _) {},
    );

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    // Flutter's square Ahem test font forces a line break after almost every
    // word. Measure desktop typography with the SDK's actual proportional font.
    final root = Platform.environment['FLUTTER_ROOT'];
    final font = [
      File('$root/bin/cache/artifacts/material_fonts/Roboto-Regular.ttf'),
      File('/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf'),
      File('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'),
      File('/System/Library/Fonts/Supplemental/Arial.ttf'),
      File('C:/Windows/Fonts/arial.ttf'),
    ].firstWhere((f) => f.existsSync());
    final bytes = await font.readAsBytes();
    await (FontLoader('HeroMetrics')
      ..addFont(Future.value(ByteData.sublistView(bytes)))).load();
  });
  testWidgets('desktop hero is full-bleed and about 740px tall at 1333px',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(1333, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_host(_hero()));
    await tester.pumpAndSettle();

    final Size size = tester.getSize(find.byType(HeroPanel));
    expect(size.width, 1333, reason: 'hero must span the whole viewport');
    expect(size.height, greaterThanOrEqualTo(700));
    expect(size.height, lessThanOrEqualTo(820));
    expect(tester.takeException(), isNull);
  });

  testWidgets('the original ridge stays clear above the network and phone copy',
      (tester) async {
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    for (final width in [1333.0, 390.0]) {
      tester.view.physicalSize = Size(width, 900);
      await tester.pumpWidget(_host(_hero()));
      await tester.pumpAndSettle();
      final photo = find.byKey(const ValueKey('hero-alpine-photo'));
      final image = tester.widget<Image>(photo);
      expect((image.image as AssetImage).assetName, 'assets/brand/hero.jpg');
      expect(image.fit, BoxFit.cover);
      final frame = tester.getRect(photo);
      expect(frame.width, width);
      final wash = tester.widget<DecoratedBox>(
          find.byKey(const ValueKey('hero-reading-gradient')));
      final fade = (wash.decoration as BoxDecoration).gradient! as LinearGradient;
      final row = find.byKey(const ValueKey('hero-tile-marketing'));
      final tile = tester.widget<Material>(find.ancestor(
        of: row, matching: find.byType(Material),
      ).first);
      expect(tile.color!.a, inInclusiveRange(0.70, 0.85));
      if (width > 920) {
        for (final slug in ['marketing', 'manager', 'testlab']) {
          final item = find.byKey(ValueKey('hero-tile-$slug'));
          expect(tester.getTopLeft(item).dy - frame.top, greaterThan(frame.height * 0.34));
        }
        expect(fade.colors.last.a, 0);
        expect(fade.stops!.last, lessThan(0.67));
      } else {
        final panel = find.byKey(const ValueKey('hero-phone-copy'));
        expect(tester.getTopLeft(panel).dy - frame.top, greaterThan(frame.height * 0.35));
        expect(fade.colors.first.a, 0);
        expect(fade.stops!.first, greaterThan(0.38));
        expect(tester.getTopLeft(find.text('Any business.\nEvery ambition.')).dy, lessThan(844));
      }
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('desktop hero is capped on very wide monitors',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(2560, 1440);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_host(_hero()));
    await tester.pumpAndSettle();

    final Size size = tester.getSize(find.byType(HeroPanel));
    expect(size.width, 2560);
    expect(size.height, lessThanOrEqualTo(900));
    expect(tester.takeException(), isNull);
  });

  testWidgets('phone hero has no fixed height and does not overflow',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_host(_hero()));
    await tester.pumpAndSettle();

    final Size size = tester.getSize(find.byType(HeroPanel));
    expect(size.width, 390);
    expect(tester.takeException(), isNull);
  });

  testWidgets('phone hero survives doubled text without overflow',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(LocaleScope(
      controller: LocaleController(),
      child: MaterialApp(
        theme: ThemeData(fontFamily: 'HeroMetrics'),
        home: Builder(
          builder: (BuildContext context) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(2.0)),
            child: Scaffold(body: SingleChildScrollView(child: _hero())),
          ),
        ),
      ),
    ));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });
}
