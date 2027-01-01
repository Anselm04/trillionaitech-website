import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/strings.dart';
import 'package:trillionai_flagship/site_search.dart';

void main() {
  for (final language in ['en', 'es']) {
    test('every route has a distinct, safe browser title in $language', () {
      final strings = SiteStrings(language);
      final titles = <String>{};
      for (final path in allRoutes) {
        final meta = pageMetadata(path, strings);
        expect(meta.title, endsWith(' — TrillionAI Tech'));
        expect(titles.add(meta.title), isTrue, reason: path);
        expect(meta.description.trim().isNotEmpty, isTrue, reason: path);
        expect(meta.description, isNot(contains('null')));
        expect(meta.title, isNot(contains('#/')));
      }
      final unknown = pageMetadata('/unknown?email=fictional', strings);
      expect(unknown.title, isNot(contains('fictional')));
      expect(unknown.description, isNot(contains('fictional')));
    });
  }

  test('descriptions reflect stage, and language changes on the current route', () {
    const en = SiteStrings('en');
    const es = SiteStrings('es');
    expect(pageMetadata('/products/appforge', en).description, contains('In development'));
    expect(pageMetadata('/products/education', en).description, contains('Planned'));
    expect(pageMetadata('/products/appforge', es).description, contains('En desarrollo'));
    expect(pageMetadata('/contact', es).title, isNot(pageMetadata('/contact', en).title));
  });
}
