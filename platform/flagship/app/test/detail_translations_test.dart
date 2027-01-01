import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/i18n/strings.dart';

void main() {
  test('French detail headings and form labels resolve offline', () {
    final s = SiteStrings.forLocale('fr');
    expect(s.heading('capabilities', 'Planned capabilities'), 'Fonctionnalités prévues');
    expect(s.enquiry('name', 'Your name'), 'Votre nom');
    expect(s.action('retry', 'Retry'), 'Réessayer');
    expect(s.heading('unknown', 'English fallback'), 'English fallback');
  });
  test('German detail labels resolve without changing Spanish selection', () {
    final s = SiteStrings.forLocale('de');
    expect(s.heading('availability', 'Availability'), 'Verfügbarkeit');
    expect(s.enquiry('required', 'Required'), 'Erforderlich');
    expect(s.isTranslated, isFalse);
    expect(SiteStrings.forLocale('es').heading('availability', 'Availability'), 'Disponibilidad');
    expect(SiteStrings.forLocale('en').heading('availability', 'Availability'), 'Availability');
  });
}
