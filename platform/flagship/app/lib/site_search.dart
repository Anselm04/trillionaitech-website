// Site search for the flagship website.
//
// The Studio site opens a command palette with Cmd/Ctrl+K and searches
// products, services and pages. This is the Flutter equivalent: one dialog,
// opened from the header or the keyboard shortcut, that searches every route
// the app actually publishes.
//
// Nothing here is hardcoded per product or per service. The entries are built
// from `appRoutes`, `products` and `services` in `content.dart`, so a product
// or service added there appears in search without touching this file, and a
// path that is not in `allRoutes` can never be returned.

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'content.dart';
import 'topic_content.dart' show topicTitles, topicIntros;
import 'i18n/es_content.dart';
import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';

/// Opens the site search dialog.
///
/// [go] is the app's own navigation callback, so a chosen result lands on the
/// same route the header would take you to. The dialog closes before [go] runs.
Future<void> showSiteSearch(BuildContext context, ValueChanged<String> go) async {
  // Let the editing overlay and its semantics leave the viewport before
  // laying out the destination page, including at tablet breakpoints.
  final route = DialogRoute<String>(
    context: context,
    builder: (_) => const _SiteSearchDialog(),
  );
  final path = await Navigator.of(context).push(route);
  await route.completed;
  if (context.mounted && path != null) go(path);
}

/// English titles for the static routes. Spanish comes from [SiteStrings].
const Map<String, String> _pageTitles = <String, String>{
  ...topicTitles,
  '/': 'Home',
  '/ecosystem': 'Ecosystem',
  '/products': 'Products',
  '/services': 'Services',
  '/solutions': 'Solutions',
  '/industries': 'Industries',
  '/portfolio': 'Portfolio',
  '/about': 'About',
  '/faq': 'FAQ',
  '/contact': 'Contact',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
};

/// English one-line descriptions for the static routes. Spanish comes from
/// [SiteStrings.pageIntro]; the home page has no Spanish intro entry, so its
/// translation lives here.
const Map<String, String> _pageIntros = <String, String>{
  ...topicIntros,
  '/': 'Preview TrillionAI Tech’s software ecosystem in New Zealand. Seven products are in development and two are planned. Purchases are closed.',
  '/ecosystem': 'One ecosystem, nine products, and the ten stages of the business lifecycle.',
  '/products':
      'Check the current development stage of each product.',
  '/services': 'Explore services and what affects the scope of a project.',
  '/solutions': 'How the pieces fit a real business, from first enquiry to follow-up.',
  '/industries': 'Explore how the ecosystem could fit your industry.',
  '/portfolio': 'Explore original design concepts.',
  '/about': 'We build websites and apps for small businesses in Palmerston North, New Zealand, and beyond.',
  '/faq': 'Straight answers, including the awkward ones.',
  '/contact': 'Plan a project and find our contact details.',
  '/privacy': 'How this website handles your information.',
  '/terms': 'The terms on which this site is offered.',
};

String _t(bool es, String english, String spanish) => es ? spanish : english;

enum _Kind { page, product, service }

class _SearchEntry {
  const _SearchEntry({
    required this.path,
    required this.title,
    required this.description,
    required this.kind,
    this.keywords = '',
  });

  final String path;
  final String title;
  final String description;
  final _Kind kind;

  /// Extra text that is searched but not shown, such as the product summary.
  final String keywords;
}

/// Lower-case and strip the accents Spanish uses, so "diseno" finds "diseño".
const Map<String, String> _accents = <String, String>{
  'á': 'a', 'à': 'a', 'ä': 'a', 'â': 'a', 'ã': 'a', //
  'é': 'e', 'è': 'e', 'ë': 'e', 'ê': 'e', //
  'í': 'i', 'ì': 'i', 'ï': 'i', 'î': 'i', //
  'ó': 'o', 'ò': 'o', 'ö': 'o', 'ô': 'o', 'õ': 'o', //
  'ú': 'u', 'ù': 'u', 'ü': 'u', 'û': 'u', //
  'ñ': 'n', 'ç': 'c', //
};

String _fold(String input) {
  final StringBuffer out = StringBuffer();
  for (final int rune in input.toLowerCase().runes) {
    final String ch = String.fromCharCode(rune);
    out.write(_accents[ch] ?? ch);
  }
  return out.toString();
}

/// Every searchable entry, in the order the site publishes it.
///
/// Built from `content.dart` on every call, so it follows the catalogue and the
/// service list rather than a copy of them. Anything whose path is not in
/// [allRoutes] is dropped, which is what keeps a result from ever pointing at a
/// route the app does not serve.
List<_SearchEntry> _entriesFor(SiteStrings s) {
  final bool es = s.isTranslated;
  final List<_SearchEntry> entries = <_SearchEntry>[];

  for (final String path in appRoutes) {
    final String key = path == '/' ? 'home' : path.substring(1);
    final String title = path == '/'
        ? _t(es, 'Home', 'Inicio')
        : s.pageTitle(key, _pageTitles[path] ?? path);
    final String intro = path == '/'
        ? _t(
            es,
            _pageIntros['/']!,
            'Vista previa de TrillionAI Tech, un estudio de software de Nueva Zelanda. Siete productos están en desarrollo y dos están planificados. No se admiten compras.',
          )
        : s.pageIntro(key, _pageIntros[path] ?? '');
    entries.add(_SearchEntry(
      path: path,
      title: title,
      description: intro,
      keywords: path == '/'
          ? _t(es, 'Any business. Every ambition. One intelligent ecosystem.',
              'Cualquier negocio. Toda ambición. Un ecosistema inteligente.')
          : '',
      kind: _Kind.page,
    ));
  }

  for (final Product product in products) {
    final EsProductCopy? copy = s.product(product.slug);
    final status = s.status(
      product.stage == 'planned' ? 'planned' : 'inDevelopment',
      product.stageLabel,
    );
    entries.add(_SearchEntry(
      path: product.path,
      title: product.name,
      description: '$status. ${copy?.tagline ?? product.tagline}',
      keywords: '${product.summary} ${copy?.summary ?? ''} ${product.slug}',
      kind: _Kind.product,
    ));
  }

  for (final Service service in services) {
    final EsServiceCopy? copy = s.service(service.slug);
    entries.add(_SearchEntry(
      path: service.path,
      title: copy?.title ?? service.name,
      description: copy?.summary ?? service.summary,
      keywords: '${service.name} ${service.summary} ${service.slug}',
      kind: _Kind.service,
    ));
  }

  final Set<String> valid = allRoutes.toSet();
  return entries
      .where((_SearchEntry entry) => valid.contains(entry.path))
      .toList(growable: false);
}

/// Use the same localized, public-only content for browser and search results.
/// Never expose the raw hash, query string or visitor's project brief.
({String title, String description}) pageMetadata(String path, SiteStrings s) {
  for (final entry in _entriesFor(s)) {
    if (entry.path != path) continue;
    return (title: '${entry.title} — TrillionAI Tech', description: entry.description);
  }
  return (
    title: _t(s.isSpanish, 'Page not found', 'Página no encontrada') +
        ' — TrillionAI Tech',
    description: _t(s.isSpanish, 'Return to the home page to explore the site.',
        'Vuelva al inicio para explorar el sitio.'),
  );
}

/// Filter and order the entries for [query].
///
/// Every word in the query has to appear somewhere in the entry. Title matches
/// come first, then description matches, and ties keep the site's own order.
List<_SearchEntry> _rank(List<_SearchEntry> entries, String query) {
  final String q = _fold(query.trim());
  if (q.isEmpty) return entries;

  final List<String> tokens = q
      .split(RegExp(r'\s+'))
      .where((String token) => token.isNotEmpty)
      .toList(growable: false);

  final List<MapEntry<int, _SearchEntry>> scored = <MapEntry<int, _SearchEntry>>[];
  for (int i = 0; i < entries.length; i++) {
    final _SearchEntry entry = entries[i];
    final String title = _fold(entry.title);
    final String haystack =
        _fold('${entry.title} ${entry.description} ${entry.keywords} ${entry.path}');
    if (!tokens.every(haystack.contains)) continue;

    final int rank;
    if (title.startsWith(q)) {
      rank = 0;
    } else if (title.contains(q)) {
      rank = 1;
    } else if (tokens.every(title.contains)) {
      rank = 2;
    } else {
      rank = 3;
    }
    scored.add(MapEntry<int, _SearchEntry>(rank * 1000 + i, entry));
  }

  scored.sort((MapEntry<int, _SearchEntry> a, MapEntry<int, _SearchEntry> b) =>
      a.key.compareTo(b.key));
  return scored.map((MapEntry<int, _SearchEntry> e) => e.value).toList(growable: false);
}

String _countLabel(bool es, int count) {
  if (count == 0) return _t(es, 'No matches', 'Sin coincidencias');
  if (count == 1) return _t(es, '1 result', '1 resultado');
  return _t(es, '$count results', '$count resultados');
}

class _SiteSearchDialog extends StatefulWidget {
  const _SiteSearchDialog();

  @override
  State<_SiteSearchDialog> createState() => _SiteSearchDialogState();
}

class _SiteSearchDialogState extends State<_SiteSearchDialog> {
  final TextEditingController _query = TextEditingController();
  final FocusNode _focus = FocusNode();
  final ScrollController _resultsScroll = ScrollController();
  String _text = '';
  bool _opening = false;

  @override
  void dispose() {
    _query.dispose();
    _focus.dispose();
    _resultsScroll.dispose();
    super.dispose();
  }

  void _close() {
    Navigator.of(context).maybePop();
  }

  void _open(_SearchEntry entry) {
    if (_opening) return;
    _opening = true;
    _focus.unfocus();
    Navigator.of(context).pop(entry.path);
  }

  @override
  Widget build(BuildContext context) {
    final SiteStrings s = LocaleScope.stringsOf(context);
    final bool es = s.isTranslated;
    final ThemeData theme = Theme.of(context);
    final List<_SearchEntry> entries = _entriesFor(s);
    final List<_SearchEntry> results = _rank(entries, _text);

    return CallbackShortcuts(
      bindings: <ShortcutActivator, VoidCallback>{
        const SingleActivator(LogicalKeyboardKey.escape): _close,
      },
      child: Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(
                      child: TextField(
                        controller: _query,
                        focusNode: _focus,
                        autofocus: true,
                        textInputAction: TextInputAction.search,
                        onChanged: (String value) {
                          if (_resultsScroll.hasClients) _resultsScroll.jumpTo(0);
                          setState(() => _text = value);
                        },
                        onSubmitted: (value) {
                          final matches = _rank(entries, value);
                          if (matches.isNotEmpty) _open(matches.first);
                        },
                        decoration: InputDecoration(
                          prefixIcon: const Icon(Icons.search),
                          labelText: _t(es, 'Search the site', 'Buscar en el sitio'),
                          hintText: _t(
                            es,
                            'Products, services and pages',
                            'Productos, servicios y páginas',
                          ),
                          border: const OutlineInputBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton(
                      tooltip: _t(es, 'Close search', 'Cerrar búsqueda'),
                      constraints: const BoxConstraints.tightFor(width: 44, height: 44),
                      onPressed: _close,
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Semantics(
                  container: true,
                  liveRegion: true,
                  child: Text(
                    _countLabel(es, results.length),
                    style: theme.textTheme.bodySmall,
                  ),
                ),
                const SizedBox(height: 4),
                Flexible(
                  child: SingleChildScrollView(
                    controller: _resultsScroll,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        if (results.isEmpty)
                          _NoResults(es: es)
                        else ...[
                          Text(
                            _t(es, 'Enter opens the first match · Esc closes',
                                'Intro abre la primera coincidencia · Esc cierra'),
                            style: theme.textTheme.bodySmall,
                          ),
                          for (final entry in results)
                            _ResultTile(
                              entry: entry,
                              es: es,
                              onTap: () => _open(entry),
                            ),
                        ],
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ResultTile extends StatelessWidget {
  const _ResultTile({required this.entry, required this.es, required this.onTap});

  final _SearchEntry entry;
  final bool es;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final IconData icon;
    final String kindLabel;
    switch (entry.kind) {
      case _Kind.page:
        icon = Icons.article_outlined;
        kindLabel = _t(es, 'Page', 'Página');
      case _Kind.product:
        icon = Icons.widgets_outlined;
        kindLabel = _t(es, 'Product', 'Producto');
      case _Kind.service:
        icon = Icons.handyman_outlined;
        kindLabel = _t(es, 'Service', 'Servicio');
    }

    return ListTile(
      key: ValueKey<String>('search-result-${entry.path}'),
      contentPadding: const EdgeInsets.symmetric(horizontal: 4),
      leading: Icon(icon),
      title: Text(entry.title),
      subtitle: Text(
        '$kindLabel · ${entry.description}',
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
      ),
      onTap: onTap,
    );
  }
}

class _NoResults extends StatelessWidget {
  const _NoResults({required this.es});

  final bool es;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(Icons.search_off, size: 32, color: theme.colorScheme.onSurfaceVariant),
          const SizedBox(height: 10),
          Text(
            _t(es, 'Nothing matches that yet.', 'Todavía no hay coincidencias.'),
            style: theme.textTheme.titleMedium,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(
            _t(
              es,
              'Try a product name, a service such as “website development”, '
                  'or a page such as “contact”.',
              'Pruebe con el nombre de un producto, un servicio como '
                  '«desarrollo de sitios web» o una página como «contacto».',
            ),
            style: theme.textTheme.bodySmall,
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}
