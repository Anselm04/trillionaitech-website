import 'landing_a.dart';
import 'landing_b.dart';
import 'landing_c.dart';
import 'landing_d.dart';
import 'landing_e.dart';
import 'landing_f.dart';
import 'landing_g.dart';
import 'landing_h.dart';

/// Offline landing, navigation, and availability copy for partial locales.
/// Omitted keys keep the English source. All other Spanish copy lives in
/// es_strings.dart and es_content.dart.
const landingTranslations = <String, Map<String, String>>{
  'es': {
    'a11y.findLanguage': 'Buscar idioma',
    'a11y.noLanguage': 'No se encontró ningún idioma.',
    'a11y.languageFallback': 'Los textos que aún no se hayan traducido se mostrarán en inglés.',
    'a11y.search': 'Buscar',
    'a11y.origin': 'Hecho en Nueva Zelanda.',
  },
  ...landingGroupA,
  ...landingGroupB,
  ...landingGroupC,
  ...landingGroupD,
  ...landingGroupE,
  ...landingGroupF,
  ...landingGroupG,
  ...landingGroupH,
};
