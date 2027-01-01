// A compact, searchable directory of the industries the ecosystem is meant to
// support.
//
// The audited Industries page listed twenty examples in one long column: fine
// on a desktop, slow on a phone where a visitor has to scroll and read every
// line to find their own trade. This widget adds a local, bilingual search over
// the names and the one-line descriptions, so "fence", "salud" or
// "construccion" finds the right row without leaving the page.
//
// Nothing is captured, stored, sent or measured here. The only output is the
// navigation callback the shell already owns, so the directory cannot create a
// lead, a contact record or a claim about availability.
//
// One content defect is repaired rather than hidden: `es_content.dart` carries
// nineteen Spanish industries while `content.dart` carries twenty, so a Spanish
// visitor lost "Local services" from the list. [industryEntriesFor] merges the
// two positionally and supplies the missing Spanish line, which keeps the page
// at twenty rows in both languages until the translation file catches up.

import 'package:flutter/material.dart';

import 'content.dart';
import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';

/// One directory row: a name and its one-line description, already in the
/// language the visitor is reading.
@immutable
class IndustryEntry {
  const IndustryEntry(this.name, this.detail);

  final String name;
  final String detail;
}

/// Spanish copy for entries `es_content.dart` does not carry yet.
///
/// Keyed by the English name, so a reordering of the English list cannot attach
/// the wrong translation to the wrong row. Only consulted when the visitor is
/// reading Spanish.
const Map<String, IndustryEntry> _spanishFallback = <String, IndustryEntry>{
  'Local services': IndustryEntry(
    'Servicios locales',
    'Consultas, presupuestos, reservas y clientes que vuelven.',
  ),
};

/// The rows to show for [strings].
///
/// Spanish copy wins where it exists; a missing entry falls back to the supplied
/// Spanish line, then to English. The English list decides the order and the
/// length, so the two languages can never disagree about how many industries the
/// site claims to support.
///
/// Note: `EsIndustryCopy` is declared in `es_content.dart` with a `line` field,
/// while `content_types.dart` declares a same-named class with `detail`. If the
/// duplicate is ever removed in favour of `content_types.dart`, the two `line`
/// accesses below must become `detail`.
List<IndustryEntry> industryEntriesFor(SiteStrings strings) {
  final es = strings.industries;
  final List<IndustryEntry> rows = <IndustryEntry>[];
  for (int i = 0; i < industries.length; i++) {
    final Industry english = industries[i];
    if (es != null && i < es.length) {
      rows.add(IndustryEntry(es[i].name, es[i].line));
      continue;
    }
    final IndustryEntry? supplied =
        es == null ? null : _spanishFallback[english.name];
    rows.add(supplied ?? IndustryEntry(english.name, english.detail));
  }
  return rows;
}

/// The few strings this widget adds that `es_strings.dart` does not carry yet.
///
/// Kept local so the directory can speak Spanish today without creating a
/// second source of truth for the rest of the site. Move them into
/// `es_strings.dart` the next time that file is touched.
String _t(bool translated, String english, String spanish) =>
    translated ? spanish : english;

/// Letters that carry an accent in the languages this site publishes, mapped to
/// the plain letter. Search folds both sides through this, so a visitor typing
/// "construccion" on a phone keyboard still finds "Construcción".
const Map<String, String> _fold = <String, String>{
  'á': 'a', 'à': 'a', 'ä': 'a', 'â': 'a', 'ã': 'a', 'å': 'a',
  'é': 'e', 'è': 'e', 'ë': 'e', 'ê': 'e',
  'í': 'i', 'ì': 'i', 'ï': 'i', 'î': 'i',
  'ó': 'o', 'ò': 'o', 'ö': 'o', 'ô': 'o', 'õ': 'o',
  'ú': 'u', 'ù': 'u', 'ü': 'u', 'û': 'u',
  'ñ': 'n', 'ç': 'c',
};

/// Lower case, accent-free form of [value], for comparison only.
String _normalise(String value) {
  final StringBuffer out = StringBuffer();
  for (final int rune in value.toLowerCase().runes) {
    final String character = String.fromCharCode(rune);
    out.write(_fold[character] ?? character);
  }
  return out.toString();
}

/// Splits a query into the words that must all be present.
List<String> _tokens(String query) => _normalise(query)
    .split(RegExp(r'\s+'))
    .where((String token) => token.isNotEmpty)
    .toList();

/// A searchable list of industry examples, sized for a phone.
class IndustryDirectory extends StatefulWidget {
  const IndustryDirectory({super.key, required this.go});

  /// Opens an in-app path, for example `/solutions` or `/contact`.
  final ValueChanged<String> go;

  @override
  State<IndustryDirectory> createState() => _IndustryDirectoryState();
}

class _IndustryDirectoryState extends State<IndustryDirectory> {
  final TextEditingController _controller = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _clear() {
    if (_query.isEmpty) return;
    _controller.clear();
    setState(() => _query = '');
  }

  bool _matches(IndustryEntry entry, List<String> tokens) {
    if (tokens.isEmpty) return true;
    final String haystack = _normalise('${entry.name} ${entry.detail}');
    for (final String token in tokens) {
      if (!haystack.contains(token)) return false;
    }
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final SiteStrings s = LocaleScope.stringsOf(context);
    final bool translated = s.isTranslated;

    final List<IndustryEntry> all = industryEntriesFor(s);
    final List<String> tokens = _tokens(_query);
    final List<IndustryEntry> shown = all
        .where((IndustryEntry entry) => _matches(entry, tokens))
        .toList(growable: false);

    final String countLine = tokens.isEmpty
        ? _t(
            translated,
            '${all.length} industries. Examples, not a closed list.',
            '${all.length} sectores. Ejemplos, no una lista cerrada.',
          )
        : _t(
            translated,
            'Showing ${shown.length} of ${all.length}',
            'Mostrando ${shown.length} de ${all.length}',
          );

    final List<Widget> rows = <Widget>[];
    for (int i = 0; i < shown.length; i++) {
      if (i > 0) rows.add(Divider(height: 1, color: theme.dividerColor));
      rows.add(_row(theme, shown[i]));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        TextField(
          key: const ValueKey('industry-search'),
          controller: _controller,
          onChanged: (String value) => setState(() => _query = value),
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            labelText: _t(translated, 'Search industries', 'Buscar sectores'),
            hintText: _t(
              translated,
              'Trade, sector or keyword',
              'Oficio, sector o palabra',
            ),
            prefixIcon: const Icon(Icons.search),
            suffixIcon: _query.isEmpty
                ? null
                : IconButton(
                    key: const ValueKey('industry-clear'),
                    tooltip: _t(translated, 'Clear search', 'Borrar búsqueda'),
                    onPressed: _clear,
                    icon: const Icon(Icons.close),
                  ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
        const SizedBox(height: 10),
        Semantics(
          // Announced as the list narrows, without moving focus out of the
          // field the visitor is typing in.
          liveRegion: true,
          container: true,
          child: Text(
            countLine,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.4,
            ),
          ),
        ),
        const SizedBox(height: 6),
        if (shown.isEmpty)
          _noMatch(theme, translated)
        else
          ...rows,
        const SizedBox(height: 14),
        SizedBox(
          width: double.infinity,
          child: TextButton.icon(
            key: const ValueKey('industry-solutions'),
            onPressed: () => widget.go('/solutions'),
            icon: const Icon(Icons.arrow_forward, size: 18),
            label: Text(
              _t(
                translated,
                'See how the ecosystem supports these industries',
                'Vea cómo el ecosistema apoya a estos sectores',
              ),
              textAlign: TextAlign.start,
            ),
            style: TextButton.styleFrom(
              minimumSize: const Size(0, 48),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              alignment: Alignment.centerLeft,
              foregroundColor: theme.colorScheme.primary,
            ),
          ),
        ),
      ],
    );
  }

  Widget _row(ThemeData theme, IndustryEntry entry) {
    return Padding(
      key: ValueKey('industry-row-${entry.name}'),
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            entry.name,
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            entry.detail,
            style: theme.textTheme.bodyMedium?.copyWith(
              height: 1.45,
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }

  Widget _noMatch(ThemeData theme, bool translated) {
    return Container(
      key: const ValueKey('industry-no-match'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: theme.cardColor,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: theme.dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            _t(
              translated,
              'No industry matches "${_query.trim()}"',
              'Ningún sector coincide con «${_query.trim()}»',
            ),
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            _t(
              translated,
              'These are examples, not a closed list. Tell us how your business works and we will say what fits.',
              'Son ejemplos, no una lista cerrada. Cuéntenos cómo funciona su negocio y le diremos qué encaja.',
            ),
            style: theme.textTheme.bodyMedium?.copyWith(height: 1.45),
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: TextButton.icon(
              key: const ValueKey('industry-contact'),
              onPressed: () => widget.go('/contact'),
              icon: const Icon(Icons.mail_outline, size: 18),
              label: Text(
                _t(
                  translated,
                  'Tell us about your business',
                  'Cuéntenos sobre su negocio',
                ),
                textAlign: TextAlign.start,
              ),
              style: TextButton.styleFrom(
                minimumSize: const Size(0, 48),
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 12,
                ),
                alignment: Alignment.centerLeft,
                foregroundColor: theme.colorScheme.primary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
