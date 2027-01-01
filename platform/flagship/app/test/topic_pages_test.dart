import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/locale_scope.dart';
import 'package:trillionai_flagship/topic_pages.dart';

const _guides = {
  '/ai-and-automation': ('business-automation', '/solutions'),
  '/custom-development': ('custom-software', '/portfolio'),
  '/security-and-trust': ('security-review', '/privacy'),
};

Future<LocaleController> _show(
  WidgetTester tester,
  String path,
  List<String> visits,
) async {
  await tester.binding.setSurfaceSize(const Size(320, 640));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final locale = LocaleController(save: (_) async => true);
  addTearDown(locale.dispose);
  await tester.pumpWidget(LocaleScope(
    controller: locale,
    child: MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(2)),
        child: child!,
      ),
      home: Scaffold(
        body: SingleChildScrollView(child: topicPage(path, visits.add)!),
      ),
    ),
  ));
  await tester.pumpAndSettle();
  expect(tester.takeException(), isNull);
  return locale;
}

Future<void> _tap(WidgetTester tester, Finder target) async {
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  expect(target.hitTestable(), findsOneWidget);
  await tester.tap(target);
  await tester.pumpAndSettle();
  expect(tester.takeException(), isNull);
}

void main() {
  test('both languages describe exactly the same four topics', () {
    final paths = {..._guides.keys, '/roadmap'};
    for (final copy in [topicTitles, topicIntros, topicTitlesEs, topicIntrosEs]) {
      expect(copy.keys, unorderedEquals(paths));
      expect(copy.values.every((value) => value.trim().isNotEmpty), isTrue);
    }
    for (final path in ['/', '/products', '/roadmap/extra', '/missing']) {
      expect(topicPage(path, (_) {}), isNull, reason: path);
    }
  });

  for (final entry in _guides.entries) {
    final path = entry.key;
    final (slug, related) = entry.value;
    testWidgets('$path keeps the service scope and both links in each language',
        (tester) async {
      final visits = <String>[];
      final locale = await _show(tester, path, visits);
      final service = serviceBySlug(slug)!;
      for (final code in ['en', 'es']) {
        await locale.select(code);
        await tester.pumpAndSettle();
        final es = code == 'es';
        final copy = locale.strings.service(slug);
        expect(find.text((es ? topicTitlesEs : topicTitles)[path]!), findsOneWidget);
        expect(find.text((es ? topicIntrosEs : topicIntros)[path]!), findsOneWidget);
        for (final item in copy?.includes ?? service.includes) {
          expect(find.text(item), findsOneWidget);
        }
        if (path == '/security-and-trust') {
          expect(find.textContaining(es ? 'datos ficticios' : 'fictional details'),
              findsOneWidget);
          expect(find.textContaining(es ? 'autorización expresa' : 'explicit permission'),
              findsOneWidget);
        }
        expect(visits, isEmpty);
        await _tap(tester, find.text(copy?.title ?? service.name));
        await _tap(tester, find.byType(OutlinedButton));
        expect(visits, [service.path, related]);
        expect(allRoutes, containsAll(visits));
        visits.clear();
      }
    });
  }

  testWidgets('roadmap groups and links every product by its published stage',
      (tester) async {
    final visits = <String>[];
    final locale = await _show(tester, '/roadmap', visits);
    for (final code in ['en', 'es']) {
      await locale.select(code);
      await tester.pumpAndSettle();
      final es = code == 'es';
      expect(find.text((es ? topicTitlesEs : topicTitles)['/roadmap']!), findsOneWidget);
      expect(find.textContaining(es ? 'fechas de lanzamiento' : 'release dates'),
          findsOneWidget);
      expect(find.byType(OutlinedButton), findsNWidgets(products.length));
      for (final stage in products.map((p) => p.stage).toSet()) {
        final members = products.where((p) => p.stage == stage);
        final panel = find.byKey(ValueKey('roadmap-$stage'));
        final label = es
            ? (stage == 'planned' ? 'Planificado' : 'En desarrollo')
            : members.first.stageLabel;
        expect(find.descendant(
          of: panel,
          matching: find.text('$label (${members.length})'),
        ), findsOneWidget);
        for (final product in members) {
          final button = find.descendant(of: panel, matching: find.text(product.name));
          await _tap(tester, button);
          expect(visits.last, product.path);
        }
      }
      expect(visits, unorderedEquals(products.map((p) => p.path)));
      await _tap(tester, find.byType(FilledButton));
      expect(visits.last, '/products');
      visits.clear();
    }
  });
}
