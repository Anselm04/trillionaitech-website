import 'package:flutter/material.dart';

import 'content.dart';
import 'screens.dart';

/// URL routing for the public site.
///
/// The route lives in one place — [FlagshipRouterDelegate] — so a deep link, a
/// refresh, a header tap and the browser's back button all resolve through the
/// same path, and the address bar always shows the page on screen.

const Color _navy = Color(0xFF061121);
const Color _navyDeep = Color(0xFF0B1C32);
const Color _ivory = Color(0xFFFFF7EB);
const Color _gold = Color(0xFFEDBC57);

/// Builds the home page, given a way to navigate.
///
/// The home page needs `go` so a hero tile can open the product page it names.
typedef SiteHomeBuilder = Widget Function(
    BuildContext context, ValueChanged<String> go);

/// Turns a browser URL into a route path, and a route path back into a URL.
///
/// Deep links arrive as `/products/appforge` or, from older links, as
/// `/#/products/appforge`. Both resolve to the same route.
class PathInformationParser extends RouteInformationParser<String> {
  const PathInformationParser();

  @override
  Future<String> parseRouteInformation(RouteInformation routeInformation) async {
    final Uri uri = routeInformation.uri;
    if (uri.path.isEmpty || uri.path == '/') {
      final String fragment = uri.fragment;
      if (fragment.startsWith('/')) return normalisePath(fragment);
    }
    return normalisePath(uri.path);
  }

  @override
  RouteInformation? restoreRouteInformation(String configuration) =>
      RouteInformation(uri: Uri.parse(configuration));
}

/// Holds the current route and keeps the browser address bar in step.
///
/// Every in-app navigation goes through [go], which notifies the [Router]; the
/// router reports the new route to the browser, so the URL is shareable and the
/// back and forward buttons work. A change that starts in the browser arrives
/// through [setNewRoutePath] instead.
class FlagshipRouterDelegate extends RouterDelegate<String> {
  FlagshipRouterDelegate({
    required this.homeBuilder,
    required this.enquire,
    required this.onThemeToggle,
  }) : _path = normalisePath(initialPath());

  final SiteHomeBuilder homeBuilder;
  final EnquireCallback enquire;
  final VoidCallback onThemeToggle;

  String _path;

  /// The route currently on screen.
  String get currentPath => _path;

  @override
  String get currentConfiguration => _path;

  /// Navigate. A no-op when that route is already showing.
  void go(String path) {
    final String next = normalisePath(path);
    if (next == _path) return;
    _path = next;
    notifyListeners();
  }

  @override
  Future<void> setNewRoutePath(String configuration) async {
    _path = normalisePath(configuration);
  }

  /// The system back gesture returns to the home page before leaving the site.
  @override
  Future<bool> popRoute() async {
    if (_path == '/') return false;
    go('/');
    return true;
  }

  @override
  Widget build(BuildContext context) => SiteShell(
        current: _path,
        go: go,
        homeBuilder: homeBuilder,
        enquire: enquire,
        onThemeToggle: onThemeToggle,
      );
}

/// The site frame: header, current page, footer.
class SiteShell extends StatefulWidget {
  const SiteShell({
    super.key,
    required this.current,
    required this.go,
    required this.homeBuilder,
    required this.enquire,
    required this.onThemeToggle,
  });

  final String current;
  final ValueChanged<String> go;
  final SiteHomeBuilder homeBuilder;
  final EnquireCallback enquire;
  final VoidCallback onThemeToggle;

  @override
  State<SiteShell> createState() => _SiteShellState();
}

class _SiteShellState extends State<SiteShell> {
  final ScrollController _scroll = ScrollController();

  @override
  void didUpdateWidget(SiteShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.current != widget.current && _scroll.hasClients) {
      _scroll.jumpTo(0);
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final Widget page = widget.current == '/'
        ? widget.homeBuilder(context, widget.go)
        : screenFor(widget.current, widget.go, widget.enquire);

    return Scaffold(
      body: Column(
        children: <Widget>[
          SiteHeader(
            current: widget.current,
            go: widget.go,
            onThemeToggle: widget.onThemeToggle,
          ),
          Expanded(
            child: SingleChildScrollView(
              controller: _scroll,
              child: Column(
                children: <Widget>[
                  page,
                  SiteFooter(go: widget.go),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The header: brand, navigation, language and appearance controls.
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
    return Container(
      color: _navy,
      child: SafeArea(
        bottom: false,
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final bool wide = constraints.maxWidth >= 900;
            /* Below 360 the wordmark would squeeze the controls off a phone. */
            final bool showWordmark = constraints.maxWidth >= 360;
            return Padding(
              padding: EdgeInsets.symmetric(
                horizontal: wide ? 32 : 14,
                vertical: 10,
              ),
              child: Row(
                children: <Widget>[
                  SiteBrand(onTap: () => go('/'), showWordmark: showWordmark),
                  const SizedBox(width: 12),
                  Expanded(
                    child: wide
                        ? _NavRow(current: current, go: go)
                        : const SizedBox.shrink(),
                  ),
                  const SiteLanguageButton(),
                  SiteThemeButton(onToggle: onThemeToggle),
                  if (!wide) _MenuButton(current: current, go: go),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

/// The brand: the approved gold mark and the wordmark.
class SiteBrand extends StatelessWidget {
  const SiteBrand({super.key, required this.onTap, this.showWordmark = true});

  final VoidCallback onTap;
  final bool showWordmark;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'TrillionAI Tech home',
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.all(4),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              /* The approved gold mark, not a drawn substitute. */
              Image.asset(
                'assets/brand/monogram.png',
                width: 34,
                height: 34,
                excludeFromSemantics: true,
                errorBuilder:
                    (BuildContext context, Object error, StackTrace? stack) =>
                        const SizedBox(width: 34, height: 34),
              ),
              if (showWordmark) ...<Widget>[
                const SizedBox(width: 10),
                const Text(
                  'TrillionAI Tech',
                  style: TextStyle(
                    color: _ivory,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _NavRow extends StatelessWidget {
  const _NavRow({required this.current, required this.go});

  final String current;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      alignment: WrapAlignment.end,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 2,
      runSpacing: 2,
      children: <Widget>[
        for (final NavItem item in navRoutes)
          _NavButton(item: item, active: current == item.path, go: go),
      ],
    );
  }
}

class _NavButton extends StatelessWidget {
  const _NavButton({
    required this.item,
    required this.active,
    required this.go,
  });

  final NavItem item;
  final bool active;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: () => go(item.path),
      style: TextButton.styleFrom(
        foregroundColor: active ? _gold : _ivory.withAlpha(220),
        minimumSize: const Size(0, 44),
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 10),
        textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
      ),
      child: Text(item.label),
    );
  }
}

class _MenuButton extends StatelessWidget {
  const _MenuButton({required this.current, required this.go});

  final String current;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Open menu',
      iconSize: 28,
      color: _ivory,
      icon: const Icon(Icons.menu),
      onPressed: () {
        showModalBottomSheet<void>(
          context: context,
          backgroundColor: _navyDeep,
          isScrollControlled: true,
          builder: (BuildContext sheetContext) {
            return SafeArea(
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    for (final NavItem item in <NavItem>[
                      ...navRoutes,
                      ...footerRoutes,
                    ])
                      ListTile(
                        title: Text(
                          item.label,
                          style: TextStyle(
                            color: current == item.path ? _gold : _ivory,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        onTap: () {
                          Navigator.of(sheetContext).pop();
                          go(item.path);
                        },
                      ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }
}

/// Light/dark switch.
///
/// It sits in the header rather than on one page, so the appearance the visitor
/// chose stays reachable and unchanged on every route.
class SiteThemeButton extends StatelessWidget {
  const SiteThemeButton({super.key, required this.onToggle});

  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    return IconButton(
      onPressed: onToggle,
      tooltip:
          dark ? 'Switch to light appearance' : 'Switch to dark appearance',
      color: _ivory,
      iconSize: 22,
      icon: Icon(dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
    );
  }
}

/// The language control.
///
/// Only English is implemented, so only English is offered. Listing languages
/// that would quietly fall back to English would be a false promise, so the
/// sheet says plainly what is and is not available yet.
class SiteLanguageButton extends StatelessWidget {
  const SiteLanguageButton({super.key});

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: () => showModalBottomSheet<void>(
        context: context,
        backgroundColor: _navyDeep,
        isScrollControlled: true,
        builder: (BuildContext sheetContext) => const SiteLanguageSheet(),
      ),
      tooltip: 'Language: English',
      color: _ivory,
      iconSize: 22,
      icon: const Icon(Icons.translate),
    );
  }
}

/// The languages actually available today.
class SiteLanguageSheet extends StatelessWidget {
  const SiteLanguageSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Semantics(
                header: true,
                child: const Text(
                  'Language',
                  style: TextStyle(
                    color: _ivory,
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              ListTile(
                key: const ValueKey('language-en'),
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.check_circle, color: _gold),
                title: const Text(
                  'English',
                  style: TextStyle(color: _ivory, fontWeight: FontWeight.w600),
                ),
                subtitle: const Text(
                  'English (New Zealand). The only language available today.',
                  style: TextStyle(color: Color(0xFFE3E7ED), fontSize: 13),
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Other languages are not available yet. We would rather show you '
                'English than a translation we cannot stand behind.',
                style: TextStyle(
                  color: Color(0xFFE3E7ED),
                  fontSize: 13,
                  height: 1.5,
                ),
              ),
              const SizedBox(height: 16),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => Navigator.of(context).pop(),
                  style: TextButton.styleFrom(
                    foregroundColor: _gold,
                    minimumSize: const Size(0, 44),
                  ),
                  child: const Text('Close'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The footer: brand, the remaining routes, the public email.
class SiteFooter extends StatelessWidget {
  const SiteFooter({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: _navy,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text(
            'TrillionAI Tech',
            style: TextStyle(
              color: _ivory,
              fontWeight: FontWeight.w700,
              fontSize: 18,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Built in New Zealand. Designed for the world.',
            style: TextStyle(color: Color(0xFFE3E7ED), fontSize: 13),
          ),
          const SizedBox(height: 18),
          Wrap(
            spacing: 18,
            runSpacing: 10,
            children: <Widget>[
              for (final NavItem item in footerRoutes)
                TextButton(
                  onPressed: () => go(item.path),
                  style: TextButton.styleFrom(
                    foregroundColor: _ivory,
                    minimumSize: const Size(0, 44),
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                  ),
                  child: Text(item.label),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            publicEmail,
            style: const TextStyle(color: _gold, fontSize: 13),
          ),
          const SizedBox(height: 10),
          const Text(
            'Products shown are in development. Nothing is available for purchase.',
            style: TextStyle(color: Color(0xFFE3E7ED), fontSize: 12),
          ),
        ],
      ),
    );
  }
}
