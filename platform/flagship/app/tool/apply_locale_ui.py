"""Read-only verification for the integrated locale UI. Never rewrites source."""
from pathlib import Path

app = Path(__file__).resolve().parents[1]
for path, marker in {
    'lib/main.dart': 'LocaleScope(',
    'lib/router.dart': 'controller.select(option.code)',
    'lib/hero.dart': "s.hero('primaryCta'",
    'lib/screens.dart': 's.product(product.slug)',
    'lib/i18n/strings.dart': 'String hero(',
    'lib/i18n/es_strings.dart': 'esHero',
    'test/parity_test.dart': 'language-es',
}.items():
    if marker not in (app / path).read_text(encoding='utf-8'):
        raise SystemExit(f'{path}: missing {marker}')
print('Locale bindings present. Run Flutter and browser tests for behaviour.')
