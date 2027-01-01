/// URL routing for the flagship website.
///
/// The site is one [Navigator] whose single page is rebuilt from the current
/// path, so a deep link, a refresh and the browser back button all land on the
/// same page. The header and footer live in [SiteShell], which wraps every
/// screen, so they are present on every route.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'consultation.dart' show ReviewBrief;
import 'content.dart';
import 'i18n/locale_scope.dart';
import 'i18n/locales.dart';
import 'i18n/strings.dart';
import 'i18n/native_label.dart' if (dart.library.js_interop) 'i18n/native_label_web.dart';
import 'screens.dart';
import 'skip_to_content.dart' show SkipToContent;
import 'site_search.dart' show pageMetadata, showSiteSearch;
import 'document_stub.dart'
    if (dart.library.js_interop) 'document_web.dart';

/// Builds the home page, given a way to navigate.
///
/// The home page needs `go` so a hero tile can open the product page it names.
/// The shell cannot supply it, because the shell is built *by* the router.
typedef SiteHomeBuilder = Widget Function(
    BuildContext context, ValueChanged<String> go);

/// Opens the enquiry form. Same shape as the shell's callback.
typedef SiteEnquire = Future<void> Function(String slug, String name);

/// Turns a browser URL into a route path, and a route path back into a URL.
///
/// Deep links may arrive as `/products/appforge` (path strategy) or
/// `/#/products/appforge` (hash strategy). Both resolve to the same route.
class PathInformationParser extends RouteInformationParser<String> {
  const PathInformationParser();

  @override
  Future<String> parseRouteInformation(RouteInformation routeInformation) async {
    final Uri uri = routeInformation.uri;
    final String fragment = uri.fragment;
    if (fragment.startsWith('/')) return normalisePath(fragment);
    return normalisePath(uri.path);
  }

  @override
  RouteInformation? restoreRouteInformation(String configuration) =>
      RouteInformation(uri: Uri.parse(configuration));
}

/// Owns the current route and keeps the browser URL in step.
///
/// [RouterDelegate] requires a [Listenable], so this extends [ChangeNotifier]:
/// [notifyListeners] is what tells the [Router] to rebuild after [go].
class FlagshipRouterDelegate extends RouterDelegate<String>
    with ChangeNotifier {
  FlagshipRouterDelegate({
    required this.navigatorKey,
    required this.homeBuilder,
    required this.enquire,
    this.reviewBrief,
    required this.onThemeToggle,
  });

  /// The Navigator this delegate drives.
  ///
  /// The app keeps this key so the enquiry dialog can reach the overlay, which
  /// is why the delegate builds the Navigator rather than MaterialApp.router.
  final GlobalKey<NavigatorState> navigatorKey;

  final SiteHomeBuilder homeBuilder;
  final SiteEnquire enquire;
  final ReviewBrief? reviewBrief;
  final VoidCallback onThemeToggle;

  String _path = '/';

  /// The route currently shown.
  String get currentPath => _path;

  @override
  String? get currentConfiguration => _path;

  /// Navigate to [path]. A missing leading slash is added, so callers can pass
  /// either `products/appforge` or `/products/appforge`.
  void go(String path) {
    final String next = normalisePath(path);
    if (next == _path) return;
    _path = next;
    notifyListeners();
  }

  @override
  Future<void> setNewRoutePath(String configuration) async {
    final String next = normalisePath(configuration);
    if (next == _path) return;
    _path = next;
    notifyListeners();
  }

  @override
  Widget build(BuildContext context) => Navigator(
        key: navigatorKey,
        pages: <Page<void>>[
          MaterialPage<void>(
            // A constant key keeps one page and updates it in place, so the
            // shell keeps its scroll controller and the URL stays in step.
            key: const ValueKey<String>('flagship-site'),
            child: SiteShell(
              current: _path,
              go: go,
              homeBuilder: homeBuilder,
              enquire: enquire,
              reviewBrief: reviewBrief,
              onThemeToggle: onThemeToggle,
            ),
          ),
        ],
        onDidRemovePage: (Page<Object?> page) {},
      );

  @override
  Future<bool> popRoute() async {
    final NavigatorState? navigator = navigatorKey.currentState;
    if (navigator != null && navigator.canPop()) {
      // A pending receipt must survive system Back until the POST resolves.
      return navigator.maybePop();
    }
    if (_path == '/') return false;
    go('/');
    return true;
  }
}

/// The frame every page sits in: header, the page itself, then the footer.
class SiteShell extends StatefulWidget {
  const SiteShell({
    super.key,
    required this.current,
    required this.go,
    required this.homeBuilder,
    required this.enquire,
    this.reviewBrief,
    required this.onThemeToggle,
  });

  final String current;
  final ValueChanged<String> go;
  final SiteHomeBuilder homeBuilder;
  final SiteEnquire enquire;
  final ReviewBrief? reviewBrief;
  final VoidCallback onThemeToggle;

  @override
  State<SiteShell> createState() => _SiteShellState();
}

class _SiteShellState extends State<SiteShell> {
  final ScrollController _scroll = ScrollController();

  void _updateMetadata() {
    final meta = pageMetadata(widget.current, LocaleScope.stringsOf(context));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) updatePageMetadata(meta.title, meta.description);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _updateMetadata();
  }

  @override
  void didUpdateWidget(SiteShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.current == widget.current) return;
    _updateMetadata();

    // A deep link can arrive before the first layout sets the scroll extents.
    final String route = widget.current;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || route != widget.current) return;
      _resetScrollToTop();
    });
  }

  void _resetScrollToTop() {
    if (!_scroll.hasClients) return;
    for (final position in List<ScrollPosition>.of(_scroll.positions)) {
      if (!position.hasPixels ||
          !position.hasContentDimensions ||
          !position.hasViewportDimension) {
        continue;
      }
      if ((position.pixels - position.minScrollExtent).abs() < 0.5) continue;
      position.jumpTo(position.minScrollExtent);
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final rtl = localeOption(LocaleScope.stringsOf(context).localeCode).rtl;
    final page = Scaffold(
      backgroundColor: dark ? const Color(0xff061121) : const Color(0xfff7f4ed),
      body: SkipToContent(
        label: LocaleScope.stringsOf(context).isSpanish
            ? 'Saltar al contenido'
            : 'Skip to content',
        header: SiteHeader(
          current: widget.current,
          go: widget.go,
          onThemeToggle: widget.onThemeToggle,
        ),
        child: Scrollbar(
          controller: _scroll,
          child: SingleChildScrollView(
            controller: _scroll,
            child: Column(
              children: <Widget>[
                if (widget.current == '/')
                  widget.homeBuilder(context, widget.go)
                else
                  screenFor(widget.current, widget.go, widget.enquire,
                      reviewBrief: widget.reviewBrief),
                SiteFooter(go: widget.go),
              ],
            ),
          ),
        ),
      ),
    );
    return Directionality(
      textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
      child: page,
    );
  }
}

/// The site header: brand, primary navigation, search, appearance and language.
class SiteHeader extends StatelessWidget {
  const SiteHeader({
    super.key,
    required this.current,
    required this.go,
    required this.onThemeToggle,
  });

  final String current;
  final ValueChanged<String> go;
  final VoidCallback onThemeToggle;

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    return Material(
      color: dark ? const Color(0xff061121) : const Color(0xfff7f4ed),
      child: SafeArea(
        bottom: false,
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints box) {
            final bool wide = box.maxWidth >= 900;
            // The full wordmark needs room. Below that the short form keeps the
            // brand legible without pushing the controls off a phone screen.
            final bool fullWordmark = box.maxWidth >= 620;
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: box.maxWidth >= 1200 ? 32 : 16,
                    vertical: 8,
                  ),
                  child: Row(
                    children: <Widget>[
                      if (wide) ...<Widget>[
                        ConstrainedBox(
                          constraints: BoxConstraints(maxWidth: box.maxWidth * 0.4),
                          child: SiteBrand(go: go),
                        ),
                        const SizedBox(width: 8),
                        Expanded(child: _NavRow(current: current, go: go)),
                        const SizedBox(width: 8),
                      ] else
                        // On a phone the brand is the only thing that can give
                        // way, so it flexes and ellipsises while the controls
                        // keep their 44px targets.
                        Flexible(
                          child: SiteBrand(
                            go: go,
                            wordmark: fullWordmark
                                ? 'TRILLIONAI TECH / NEW ZEALAND'
                                : 'TRILLIONAI TECH',
                          ),
                        ),
                      _SearchButton(go: go),
                      SiteThemeButton(onPressed: onThemeToggle),
                      SiteLanguageButton(),
                      if (!wide) _MenuButton(current: current, go: go),
                    ],
                  ),
                ),
                Container(
                  height: 1,
                  color:
                      dark ? const Color(0x33edbc57) : const Color(0x3372500f),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// The approved gold monogram and wordmark, which returns to the home page.
class SiteBrand extends StatelessWidget {
  const SiteBrand({
    super.key,
    required this.go,
    this.wordmark = 'TRILLIONAI TECH / NEW ZEALAND',
  });

  final ValueChanged<String> go;

  /// The wordmark text. Shortened on narrow screens so the header never
  /// overflows; the monogram still carries the brand.
  final String wordmark;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: 'TrillionAI Tech, home',
        child: InkWell(
          onTap: () => go('/'),
          borderRadius: BorderRadius.circular(10),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Image.asset(
                  'assets/brand/monogram.png',
                  width: 40,
                  height: 38,
                  excludeFromSemantics: true,
                  errorBuilder: (BuildContext context, Object error,
                          StackTrace? stack) =>
                      const SizedBox(width: 40, height: 38),
                ),
                const SizedBox(width: 10),
                Flexible(
                  child: Text(
                    wordmark,
                    overflow: TextOverflow.ellipsis,
                    maxLines: 1,
                    style: TextStyle(
                      fontSize: 12,
                      letterSpacing: 1.6,
                      fontWeight: FontWeight.w700,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
}

/// Maps a route to its translation key.
///
/// The key is separate from the path so the URL stays stable while the label
/// changes language. An unknown path falls through to the English label.
String _navKeyFor(String path) => switch (path) {
      '/ecosystem' => 'ecosystem',
      '/products' => 'products',
      '/services' => 'services',
      '/solutions' => 'solutions',
      '/industries' => 'industries',
      '/portfolio' => 'portfolio',
      '/about' => 'about',
      '/faq' => 'faq',
      '/contact' => 'contact',
      _ => '',
    };

class _NavRow extends StatelessWidget {
  const _NavRow({required this.current, required this.go});

  final String current;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) => Wrap(
        alignment: WrapAlignment.end,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 2,
        runSpacing: 2,
        children: <Widget>[
          for (final NavItem item in navRoutes)
            _NavButton(
              label: LocaleScope.stringsOf(context)
                  .nav(_navKeyFor(item.path), item.label),
              selected: current == item.path,
              onPressed: () => go(item.path),
            ),
        ],
      );
}

class _NavButton extends StatelessWidget {
  const _NavButton({
    required this.label,
    required this.selected,
    required this.onPressed,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return Semantics(
      container: true,
      selected: selected,
      button: true,
      label: label,
      excludeSemantics: true,
      onTap: onPressed,
      child: TextButton(
        onPressed: onPressed,
        style: TextButton.styleFrom(
          minimumSize: const Size(44, 44),
          padding: const EdgeInsets.symmetric(horizontal: 10),
          foregroundColor: selected ? scheme.primary : null,
        ),
        child: Text(
          label,
          style: TextStyle(
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            decoration: selected ? TextDecoration.underline : null,
            decorationColor: scheme.primary,
          ),
        ),
      ),
    );
  }
}

class _MenuButton extends StatelessWidget {
  const _MenuButton({required this.current, required this.go});

  final String current;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: LocaleScope.stringsOf(context).a11y('openMenu', 'Open menu'),
        constraints: const BoxConstraints.tightFor(width: 44, height: 44),
        padding: EdgeInsets.zero,
        onPressed: () => showModalBottomSheet<void>(
          context: context,
          showDragHandle: true,
          isScrollControlled: true,
          builder: (BuildContext sheet) => SafeArea(
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  for (final NavItem item in navRoutes)
                    ListTile(
                      title: Text(LocaleScope.stringsOf(context)
                          .nav(_navKeyFor(item.path), item.label)),
                      selected: current == item.path,
                      onTap: () {
                        Navigator.of(sheet).pop();
                        go(item.path);
                      },
                    ),
                  const Divider(),
                  for (final NavItem item in footerRoutes)
                    ListTile(
                      title: Text(LocaleScope.stringsOf(context)
                          .pageTitle(item.path.substring(1), item.label)),
                      selected: current == item.path,
                      onTap: () {
                        Navigator.of(sheet).pop();
                        go(item.path);
                      },
                    ),
                ],
              ),
            ),
          ),
        ),
        icon: const Icon(Icons.menu),
      );
}

/// Keep the shortcut available even before a visitor focuses the header.
class _SearchButton extends StatefulWidget {
  const _SearchButton({required this.go});

  final ValueChanged<String> go;

  @override
  State<_SearchButton> createState() => _SearchButtonState();
}

class _SearchButtonState extends State<_SearchButton> {
  static const _shortcuts = [
    SingleActivator(LogicalKeyboardKey.keyK, control: true, includeRepeats: false),
    SingleActivator(LogicalKeyboardKey.keyK, meta: true, includeRepeats: false),
  ];
  bool _searchOpen = false;

  @override
  void initState() {
    super.initState();
    HardwareKeyboard.instance.addHandler(_handleKey);
  }

  @override
  void dispose() {
    HardwareKeyboard.instance.removeHandler(_handleKey);
    super.dispose();
  }

  bool _handleKey(KeyEvent event) {
    if (!_shortcuts.any((key) => key.accepts(event, HardwareKeyboard.instance))) {
      return false;
    }
    if (_searchOpen) return true;
    // Leave the keyboard to the menu, language picker or enquiry form.
    if (ModalRoute.of(context)?.isCurrent != true) return false;
    unawaited(_openSearch());
    return true;
  }

  Future<void> _openSearch() async {
    if (_searchOpen) return;
    _searchOpen = true;
    try {
      await showSiteSearch(context, widget.go);
    } finally {
      _searchOpen = false;
    }
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: LocaleScope.stringsOf(context).a11y('search', 'Search'),
        constraints: const BoxConstraints.tightFor(width: 44, height: 44),
        padding: EdgeInsets.zero,
        onPressed: _openSearch,
        icon: const Icon(Icons.search),
      );
}

/// Switches between the light and dark appearance.
class SiteThemeButton extends StatelessWidget {
  const SiteThemeButton({super.key, required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final SiteStrings s = LocaleScope.stringsOf(context);
    return IconButton(
      onPressed: onPressed,
      constraints: const BoxConstraints.tightFor(width: 44, height: 44),
      padding: EdgeInsets.zero,
      tooltip: dark
          ? s.a11y('switchToLight', 'Switch to light appearance')
          : s.a11y('switchToDark', 'Switch to dark appearance'),
      icon: Icon(dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
    );
  }
}

/// Opens the searchable picker without widening the compact mobile header.
class SiteLanguageButton extends StatelessWidget {
  const SiteLanguageButton({super.key});

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final locale = localeOption(s.localeCode);
    return IconButton(
      tooltip: '${s.a11y('changeLanguage', 'Language')}: ${s.languageName}',
      constraints: const BoxConstraints.tightFor(width: 44, height: 44),
      padding: EdgeInsets.zero,
      onPressed: () => showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (BuildContext sheet) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(sheet).bottom),
          child: const SiteLanguageSheet(),
        ),
      ),
      icon: ExcludeSemantics(
        child: DecoratedBox(
          decoration: ShapeDecoration(
            shape: StadiumBorder(
              side: BorderSide(color: Theme.of(context).colorScheme.outline),
            ),
          ),
          child: SizedBox(
            width: 40,
            height: 30,
            child: Center(
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                nativeLabel(locale.flag, size: 13, width: 17, color: Theme.of(context).colorScheme.onSurface),
                Flexible(child: FittedBox(child: Text(locale.code.toUpperCase(),
                    textDirection: TextDirection.ltr,
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)))),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// One scroll area keeps all controls reachable with a keyboard or large text.
class SiteLanguageSheet extends StatefulWidget {
  const SiteLanguageSheet({super.key});

  @override
  State<SiteLanguageSheet> createState() => _SiteLanguageSheetState();
}

class _SiteLanguageSheetState extends State<SiteLanguageSheet> {
  final _search = TextEditingController();
  bool _selecting = false;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _select(LocaleController controller, String code) async {
    if (_selecting) return;
    _selecting = true;
    final messenger = ScaffoldMessenger.maybeOf(context);
    final route = ModalRoute.of(context);
    final saved = await controller.select(code);
    if (!mounted || route?.isCurrent != true) return;
    Navigator.of(context).maybePop();
    if (!saved) {
      messenger?.showSnackBar(SnackBar(
        content: Text(controller.strings.a11y(
            'languageNotSaved', 'Language changed for this visit only.')),
      ));
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = LocaleScope.of(context);
    final s = controller.strings;
    final matches = supportedLocales.where((o) => o.matches(_search.text)).toList();
    return Directionality(
      textDirection: localeOption(s.localeCode).rtl
          ? TextDirection.rtl
          : TextDirection.ltr,
      child: SafeArea(
        child: LayoutBuilder(builder: (context, box) {
          final columns = box.maxWidth - 32 >= 480 &&
              MediaQuery.textScalerOf(context).scale(16) <= 20 ? 2 : 1;
          // Keep the first two choices attached to the search form even
          // with a tall text scale in landscape. Virtualise the remaining rows.
          Widget languageRow(int first) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (var i = 0; i < columns; i++) ...[
                      if (i > 0) const SizedBox(width: 12),
                      Expanded(child: first + i < matches.length
                          ? _choice(context, matches[first + i], controller)
                          : const SizedBox.shrink()),
                    ],
                  ],
                ),
              );
          }
          final initial = matches.length < 2 ? matches.length : 2;
          return ListView.builder(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            itemCount: 1 + (matches.length - initial + columns - 1) ~/ columns,
            itemBuilder: (context, index) {
              if (index == 0) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                      Text(s.a11y('changeLanguage', 'Language'),
                          style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 8),
                      TextField(
                        key: const ValueKey('language-search'),
                        controller: _search,
                        style: const TextStyle(fontFamilyFallback: ['TrillionGlobal']),
                        autocorrect: false,
                        onChanged: (_) => setState(() {}),
                        textInputAction: TextInputAction.search,
                        onSubmitted: (_) {
                          if (matches.length == 1) _select(controller, matches.single.code);
                        },
                        decoration: InputDecoration(
                          labelText: s.a11y('findLanguage', 'Find a language'),
                          prefixIcon: const Icon(Icons.search),
                          border: const OutlineInputBorder(),
                          suffixIcon: _search.text.isEmpty
                              ? null
                              : IconButton(
                                  tooltip: MaterialLocalizations.of(context).deleteButtonTooltip,
                                  onPressed: () => setState(_search.clear),
                                  icon: const Icon(Icons.clear),
                                ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(s.a11y('languageFallback',
                          'Some languages cover the homepage and navigation. Other content appears in English.')),
                      const SizedBox(height: 12),
                      if (matches.isEmpty)
                        Text(s.a11y('noLanguage', 'No matching language.')),
                      for (var i = 0; i < initial; i += columns) languageRow(i),
                  ],
                );
              }
              return languageRow(initial + (index - 1) * columns);
            },
          );
        }),
      ),
    );
  }

  Widget _choice(BuildContext context, LocaleOption option, LocaleController controller) {
    final selected = option.code == controller.code;
    final scheme = Theme.of(context).colorScheme;
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: BorderSide(color: selected ? scheme.primary : scheme.outlineVariant),
    );
    void pick() => _select(controller, option.code);
    return Semantics(
      key: ValueKey<String>('language-${option.code}'),
      button: true,
      selected: selected,
      label: option.name,
      excludeSemantics: true,
      onTap: pick,
      child: Material(
        color: selected ? scheme.primary.withAlpha(20) : scheme.surface,
        shape: shape,
        child: InkWell(
          onTap: pick,
          customBorder: shape,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                SizedBox(width: 30, child: nativeLabel(option.flag,
                    size: 21, width: 29, color: scheme.onSurface)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(option.name, textDirection: option.rtl
                          ? TextDirection.rtl : TextDirection.ltr,
                          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            fontFamily: 'TrillionGlobal',
                          )),
                      Text(option.code == 'en' ? 'New Zealand' : option.englishName,
                          textDirection: TextDirection.ltr,
                          style: Theme.of(context).textTheme.bodySmall),
                    ],
                  ),
                ),
                if (selected) Icon(Icons.check, color: scheme.primary),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The site footer: legal links, contact and the current year.
class SiteFooter extends StatelessWidget {
  const SiteFooter({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final SiteStrings s = LocaleScope.stringsOf(context);
    // The legal links and the contact label follow the chosen language; the
    // closing line is translated too, so a Spanish visitor does not meet a
    // stray English sentence under the links.
    final String builtIn =
        s.a11y('origin', 'Built in New Zealand.');
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: dark ? const Color(0xff0b1c32) : const Color(0xfffff7eb),
        border: Border(
          top: BorderSide(
            color: dark ? const Color(0x33edbc57) : const Color(0x3372500f),
          ),
        ),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1200),
          child: Wrap(
            spacing: 16,
            runSpacing: 12,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text('\u00a9 ${DateTime.now().year} TrillionAI Tech. $builtIn'),
              Wrap(
                spacing: 4,
                children: <Widget>[
                  for (final NavItem item in footerRoutes)
                    TextButton(
                      onPressed: () => go(item.path),
                      child: Text(LocaleScope.stringsOf(context)
                          .pageTitle(item.path.substring(1), item.label)),
                    ),
                  TextButton(
                    onPressed: () => go('/contact'),
                    child: Text(s.nav('contact', 'Contact')),
                  ),
                ],
              ),
              Text(publicEmail),
            ],
          ),
        ),
      ),
    );
  }
}
