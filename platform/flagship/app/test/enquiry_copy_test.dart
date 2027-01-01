import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/content.dart';
import 'package:trillionai_flagship/i18n/es_content.dart';

void main() {
  test('draft notices reflect test intake and actual product stages', () {
    final privacy = privacySections.map((s) => s.body).join(' ').toLowerCase();
    final terms = termsSections.map((s) => s.body).join(' ').toLowerCase();
    expect(privacy, contains('email'));
    expect(esFaqs.last.answer, contains(publicEmail));
    expect(faqs.last.answer, contains(publicEmail));
    expect(esFaqs.last.answer, contains('datos ficticios'));
    expect(privacy, contains('fictional'));
    expect(privacy, isNot(contains('optional phone number')));
    expect(privacy, isNot(contains('ticked the separate marketing box')));
    expect(privacy, contains('separate marketing checkbox is optional and starts unchecked'));
    expect(privacy, isNot(contains('there is no marketing checkbox')));
    expect(privacy, contains('adds nobody to a mailing list'));
    expect(terms, contains('planned'));
    expect(terms, contains('in development'));
    expect(terms, isNot(contains('every product listed is in development')));
  });
}
