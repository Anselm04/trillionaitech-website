import 'package:flutter/material.dart';

import 'consultation.dart';
import 'content.dart';
import 'topic_pages.dart' show topicPage;
import 'i18n/es_pages.dart';
import 'contact_email.dart';
import 'industry_directory.dart';
import 'purchase_link_stub.dart'
    if (dart.library.js_interop) 'purchase_link_web.dart';
import 'product_plans.dart';
import 'test_checkout.dart' show sandboxCheckout;
import 'service_finder.dart';
import 'i18n/locale_scope.dart';

/// Opens the enquiry form for a product or service.
typedef EnquireCallback = Future<void> Function(String slug, String name);

const Color _navy = Color(0xFF061121);
const Color _navyDeep = Color(0xFF0B1C32);
const Color _ivory = Color(0xFFFFF7EB);
const Color _gold = Color(0xFFEDBC57);
const Color _goldDeep = Color(0xFFB77A24);

/// Gold that reads against the current surface.
Color goldOn(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? _gold : _goldDeep;

/// Reduce any URL to a route the router understands.
///
/// Strips a query string and fragment, forces a leading slash, and removes a
/// trailing slash so `/products/` and `/products` are the same page.
String normalisePath(String raw) {
  var path = raw.trim();
  if (path.isEmpty) return '/';

  final int hash = path.indexOf('#');
  if (hash >= 0) path = path.substring(0, hash);

  final int query = path.indexOf('?');
  if (query >= 0) path = path.substring(0, query);

  if (!path.startsWith('/')) path = '/$path';

  while (path.length > 1 && path.endsWith('/')) {
    path = path.substring(0, path.length - 1);
  }

  return path.isEmpty ? '/' : path;
}

/// The path the browser opened, so a deep link lands on the right page.
String initialPath() {
  final Uri base = Uri.base;
  final String fragment = base.fragment;
  if (fragment.startsWith('/')) return normalisePath(fragment);
  return normalisePath(base.path);
}

/// The illustrative workflow shown on the solutions page.
const List<String> _workflow = <String>[
  'Customer enquiry',
  'Quote prepared',
  'Quote accepted',
  'Job scheduled',
  'Team notified',
  'Work completed',
  'Invoice prepared',
  'Customer follow-up',
];

// ---------------------------------------------------------------- shell

/// The site frame: header, current page, footer.
///
/// Routing is held in state rather than delegated to a navigator, so a deep
/// link, a refresh and a header tap all resolve through the same function.
class FlagshipShell extends StatefulWidget {
  const FlagshipShell({
    super.key,
    required this.homeBuilder,
    required this.enquire,
  });

  final WidgetBuilder homeBuilder;
  final EnquireCallback enquire;

  @override
  State<FlagshipShell> createState() => _FlagshipShellState();
}

class _FlagshipShellState extends State<FlagshipShell> {
  String _path = '/';
  final ScrollController _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _path = initialPath();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _go(String path) {
    final String next = normalisePath(path);
    if (next != _path) {
      setState(() => _path = next);
    }
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  @override
  Widget build(BuildContext context) {
    final Widget page = _path == '/'
        ? widget.homeBuilder(context)
        : screenFor(_path, _go, widget.enquire);

    return Scaffold(
      body: Column(
        children: <Widget>[
          _Header(current: _path, go: _go),
          Expanded(
            child: SingleChildScrollView(
              controller: _scroll,
              child: Column(
                children: <Widget>[
                  page,
                  _Footer(go: _go),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Resolve a route to its screen.
///
/// `/` is handled by the shell, so it is not routed here. An unknown product or
/// service slug returns the not-found screen rather than a blank page.
Widget screenFor(String path, ValueChanged<String> go, EnquireCallback enquire,
    {ReviewBrief? reviewBrief}) {
  final String route = normalisePath(path);

  if (route == '/ecosystem') return EcosystemScreen(go: go);
  if (route == '/products') return ProductsScreen(go: go);
  if (route == '/services') return ServicesScreen(go: go);
  if (route == '/solutions') return SolutionsScreen(go: go);
  if (route == '/industries') return IndustriesScreen(go: go);
  if (route == '/portfolio') return PortfolioScreen(go: go);
  if (route == '/about') return AboutScreen(go: go);
  if (route == '/faq') return const FaqScreen();
  if (route == '/contact') {
    return ContactScreen(enquire: enquire, reviewBrief: reviewBrief);
  }
  final topic = topicPage(route, go);
  if (topic != null) return topic;
  if (route == '/privacy') return const LegalScreen.privacy();
  if (route == '/terms') return const LegalScreen.terms();

  if (route.startsWith('/products/')) {
    final Product? product =
        productBySlug(route.substring('/products/'.length));
    if (product == null) return NotFoundScreen(go: go);
    return ProductScreen(product: product, go: go, enquire: enquire);
  }

  if (route.startsWith('/services/')) {
    final Service? service =
        serviceBySlug(route.substring('/services/'.length));
    if (service == null) return NotFoundScreen(go: go);
    return ServiceScreen(service: service, go: go, enquire: enquire);
  }

  return NotFoundScreen(go: go);
}

// --------------------------------------------------------------- header

class _Header extends StatelessWidget {
  const _Header({required this.current, required this.go});

  final String current;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: _navy,
      child: SafeArea(
        bottom: false,
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final bool wide = constraints.maxWidth >= 900;
            return Padding(
              padding: EdgeInsets.symmetric(
                horizontal: wide ? 32 : 14,
                vertical: 10,
              ),
              child: Row(
                children: <Widget>[
                  _BrandMark(onTap: () => go('/')),
                  const SizedBox(width: 12),
                  Expanded(
                    child: wide
                        ? _NavRow(current: current, go: go)
                        : const SizedBox.shrink(),
                  ),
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

class _BrandMark extends StatelessWidget {
  const _BrandMark({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.all(4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Container(
              width: 34,
              height: 34,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: _gold, width: 1.5),
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: <Color>[Color(0xFFF3D28C), _goldDeep],
                ),
              ),
              child: const Text(
                'TA',
                style: TextStyle(
                  color: _navy,
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
                  letterSpacing: 0.5,
                ),
              ),
            ),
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

// --------------------------------------------------------------- footer

class _Footer extends StatelessWidget {
  const _Footer({required this.go});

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
          Text(
            'Built in New Zealand. Designed for the world.',
            style: TextStyle(color: _ivory.withAlpha(180), fontSize: 13),
          ),
          const SizedBox(height: 18),
          Wrap(
            spacing: 6,
            runSpacing: 2,
            children: <Widget>[
              for (final NavItem item in <NavItem>[
                ...navRoutes,
                ...footerRoutes,
              ])
                TextButton(
                  onPressed: () => go(item.path),
                  style: TextButton.styleFrom(
                    foregroundColor: _ivory.withAlpha(200),
                    minimumSize: const Size(0, 44),
                  ),
                  child: Text(
                    item.label,
                    style: const TextStyle(fontSize: 13),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 14),
          const Text(
            publicEmail,
            style: TextStyle(color: _gold, fontSize: 13),
          ),
          const SizedBox(height: 8),
          Text(
            '\u00A9 ${DateTime.now().year} TrillionAI Tech',
            style: TextStyle(color: _ivory.withAlpha(140), fontSize: 12),
          ),
        ],
      ),
    );
  }
}

// ------------------------------------------------------- shared pieces

/// A page column with a readable measure.
class PageBody extends StatelessWidget {
  const PageBody({super.key, required this.children, this.maxWidth = 1100});

  final List<Widget> children;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 40),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: children,
          ),
        ),
      ),
    );
  }
}

class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: TextStyle(
        color: goldOn(context),
        fontSize: 11,
        fontWeight: FontWeight.w700,
        letterSpacing: 2.4,
      ),
    );
  }
}

class _PageHeading extends StatelessWidget {
  const _PageHeading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
        container: true,
        header: true,
        child: Text(
          text,
          style: Theme.of(context)
              .textTheme
              .displaySmall
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
      );
}

class SectionHeading extends StatelessWidget {
  const SectionHeading(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 26, bottom: 12),
      child: Semantics(
        container: true,
        header: true,
        child: Text(
          text,
          style: Theme.of(context)
              .textTheme
              .headlineSmall
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}

class BodyText extends StatelessWidget {
  const BodyText(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Text(
        text,
        style: Theme.of(context).textTheme.bodyLarge?.copyWith(height: 1.55),
      ),
    );
  }
}

class BulletList extends StatelessWidget {
  const BulletList(this.items, {super.key});

  final List<String> items;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        for (final String item in items)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.only(top: 7, right: 10),
                  child: Container(
                    width: 6,
                    height: 6,
                    decoration: BoxDecoration(
                      color: goldOn(context),
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
                Expanded(
                  child: Text(
                    item,
                    style: Theme.of(context)
                        .textTheme
                        .bodyMedium
                        ?.copyWith(height: 1.5),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class StageBadge extends StatelessWidget {
  const StageBadge(this.label, {super.key});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: goldOn(context).withAlpha(150)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: goldOn(context),
          fontSize: 11,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.6,
        ),
      ),
    );
  }
}

class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.onTap, this.actionLabel});

  final String? actionLabel;

  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final Widget content = Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Theme.of(context).dividerColor),
        color: Theme.of(context).cardColor,
      ),
      child: child,
    );

    if (onTap == null) return content;

    return Semantics(
      container: true,
      button: true,
      label: actionLabel,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: content,
      ),
    );
  }
}

class PrimaryButton extends StatelessWidget {
  const PrimaryButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: _gold,
        foregroundColor: _navy,
        minimumSize: const Size(0, 48),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
      ),
      child: Text(label),
    );
  }
}

class OutlineButton extends StatelessWidget {
  const OutlineButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 48),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
      ),
      child: Text(label),
    );
  }
}

// -------------------------------------------------------------- screens

class EcosystemScreen extends StatelessWidget {
  const EcosystemScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    final es = copy.isTranslated;
    return PageBody(
      children: <Widget>[
        Eyebrow(es ? 'Ecosistema' : 'Ecosystem'),
        const SizedBox(height: 10),
        _PageHeading(
          es ? 'Un ecosistema, nueve productos' : 'One ecosystem, nine products',
        ),
        const SizedBox(height: 14),
        BodyText(es ? 'TrillionAI Tech desarrolla herramientas para crear, probar, lanzar, promocionar, gestionar y proteger su negocio. Podrá usarlas juntas o por separado.' :
          'TrillionAI Tech is building an intelligent ecosystem intended to help '
          'a business create, build, test, launch, market, manage, automate, '
          'protect, monitor and grow. Each product covers one part of that work, '
          'and they are designed to be used together or on their own.',
        ),
        BodyText(es ? 'Siete productos están en desarrollo y dos están planificados. Ninguno está a la venta.' :
          'Seven products are in development and two are planned. Nothing is available for purchase '
          'yet.',
        ),
        SectionHeading(es ? 'Las diez etapas' : 'The ten stages'),
        for (final LifecycleStage stage in (es ? esStages : lifecycleStages))
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                SizedBox(
                  width: 34,
                  child: Text(
                    stage.step,
                    style: TextStyle(
                      color: goldOn(context),
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        stage.name,
                        style: Theme.of(context)
                            .textTheme
                            .titleSmall
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        stage.description,
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        SectionHeading(es ? 'Los nueve productos' : 'The nine products'),
        for (final Product p in products)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Panel(
              actionLabel: copy.isTranslated ? 'Ver ${p.name}' : 'View ${p.name}',
              onTap: () => go(p.path),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  SizedBox(
                    width: double.infinity,
                    child: Wrap(
                      spacing: 12,
                      runSpacing: 6,
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: <Widget>[
                        Text(
                          p.name,
                          style: Theme.of(context)
                              .textTheme
                              .titleSmall
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        StageBadge(copy.status(p.stage == 'planned' ? 'planned' : 'inDevelopment', p.stageLabel)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    copy.product(p.slug)?.tagline ?? p.tagline,
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class ProductsScreen extends StatelessWidget {
  const ProductsScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    return PageBody(
      children: <Widget>[
        Eyebrow(copy.nav('products', 'Products')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.isTranslated ? 'Nueve productos y su disponibilidad' : 'Nine products and their availability',
        ),
        const SizedBox(height: 14),
        BodyText(copy.isTranslated
            ? 'Siete productos están en desarrollo y dos están planificados. No están a la venta ni tienen fecha de lanzamiento.'
            : 'Seven products are in development and two are planned. None is for sale, certified '
          'or released, and no release date has been set. Open any product to '
          'read what it is intended to do.',
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final int columns = constraints.maxWidth >= 900
                ? 3
                : (constraints.maxWidth >= 600 ? 2 : 1);
            const double gap = 16;
            final double width =
                (constraints.maxWidth - gap * (columns - 1)) / columns;

            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: <Widget>[
                for (final Product p in products)
                  SizedBox(
                    width: width,
                    child: Panel(
                      actionLabel: copy.isTranslated ? 'Ver ${p.name}' : 'View ${p.name}',
                      onTap: () => go(p.path),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          StageBadge(copy.status(p.stage == 'planned' ? 'planned' : 'inDevelopment', p.stageLabel)),
                          const SizedBox(height: 10),
                          Text(
                            p.name,
                            style: Theme.of(context)
                                .textTheme
                                .titleMedium
                                ?.copyWith(fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            copy.product(p.slug)?.tagline ?? p.tagline,
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                          const SizedBox(height: 12),
                          PlanSummaryLine(slug: p.slug),
                          Text(
                            copy.action('readMore', 'Read more'),
                            style: TextStyle(
                              color: goldOn(context),
                              fontWeight: FontWeight.w600,
                              fontSize: 13,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }
}

class ProductScreen extends StatelessWidget {
  const ProductScreen({
    super.key,
    required this.product,
    required this.go,
    required this.enquire,
  });

  final Product product;
  final ValueChanged<String> go;
  final EnquireCallback enquire;

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final copy = s.product(product.slug);
    return PageBody(
      children: <Widget>[
        TextButton.icon(
          onPressed: () => go('/products'),
          icon: const Icon(Icons.arrow_back, size: 18),
          label: Text(LocaleScope.stringsOf(context).action('allProducts', 'All products')),
        ),
        const SizedBox(height: 8),
        if (sandboxCheckout && Uri.base.queryParameters['checkout'] == 'test-return')
          BodyText(s.isSpanish ? 'Prueba finalizada. Este regreso no confirma un pago ni concede acceso.'
              : 'Back from test checkout. Returning does not prove payment or grant access.'),
        if (sandboxCheckout && Uri.base.queryParameters['checkout'] == 'test-cancel')
          BodyText(s.isSpanish ? 'Pago de prueba cancelado.' : 'Test checkout cancelled.'),
        StageBadge(s.status(product.stage == 'planned' ? 'planned' : 'inDevelopment', product.stageLabel)),
        const SizedBox(height: 12),
        _PageHeading(
          product.name,
        ),
        const SizedBox(height: 8),
        Text(
          copy?.tagline ?? product.tagline,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: goldOn(context),
                fontWeight: FontWeight.w600,
              ),
        ),
        const SizedBox(height: 18),
        BodyText(copy?.summary ?? product.summary),
        SectionHeading(s.heading('capabilities', 'Intended capabilities')),
        BulletList(copy?.capabilities ?? product.capabilities),
        SectionHeading(s.heading('useCase', 'Example use case')),
        BodyText(copy?.useCase ?? product.useCase),
        SectionHeading(s.isSpanish ? 'Compare los planes' : 'Compare plans'),
        PlanComparisonButton(slug: product.slug),
        const SizedBox(height: 8),
        SectionHeading(s.heading('availability', 'Availability')),
        BodyText(
          s.isTranslated ? 'Este producto aún no está a la venta y no tiene fecha de lanzamiento. Para registrar su interés, escriba a $publicEmail.' : '${product.name} is ${product.stageLabel.toLowerCase()}. It is not available for purchase, '
          'and no release date has been set. To register interest, email $publicEmail.',
        ),
        const SizedBox(height: 20),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: <Widget>[
            PrimaryButton(
              label: s.action('registerInterest', 'Register interest'),
              onPressed: () => enquire(product.slug, product.name),
            ),
            OutlineButton(
              label: s.isTranslated ? 'Hacer una pregunta' : 'Ask a question',
              onPressed: () => go('/contact'),
            ),
          ],
        ),
      ],
    );
  }
}

class ServicesScreen extends StatelessWidget {
  const ServicesScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    return PageBody(
      children: <Widget>[
        Eyebrow(copy.nav('services', 'Services')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.isTranslated ? 'Servicios para su negocio' : 'What you can commission today',
        ),
        const SizedBox(height: 14),
        BodyText(copy.isTranslated
            ? 'Explore los servicios y consulte qué incluye cada proyecto. Los productos aún no están a la venta.'
            : 'Explore the services and see what each project includes. The products are still in development or planned.',
        ),
        const SizedBox(height: 12),
        for (final Service s in services)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Panel(
              actionLabel: copy.isTranslated ? 'Ver ${copy.service(s.slug)?.title ?? s.name}' : 'View ${s.name}',
              onTap: () => go(s.path),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    copy.service(s.slug)?.title ?? s.name,
                    style: Theme.of(context)
                        .textTheme
                        .titleMedium
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    copy.service(s.slug)?.summary ?? s.summary,
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 10),
                  Text(
                    copy.action('readMore', 'Read more'),
                    style: TextStyle(
                      color: goldOn(context),
                      fontWeight: FontWeight.w600,
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class ServiceScreen extends StatelessWidget {
  const ServiceScreen({
    super.key,
    required this.service,
    required this.go,
    required this.enquire,
  });

  final Service service;
  final ValueChanged<String> go;
  final EnquireCallback enquire;

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final copy = s.service(service.slug);
    return PageBody(
      children: <Widget>[
        TextButton.icon(
          onPressed: () => go('/services'),
          icon: const Icon(Icons.arrow_back, size: 18),
          label: Text(LocaleScope.stringsOf(context).action('allServices', 'All services')),
        ),
        const SizedBox(height: 8),
        _PageHeading(
          copy?.title ?? service.name,
        ),
        const SizedBox(height: 14),
        BodyText(copy?.summary ?? service.summary),
        SectionHeading(s.heading('includes', 'What a typical project includes')),
        BulletList(copy?.includes ?? service.includes),
        SectionHeading(s.heading('pricing', 'How pricing is worked out')),
        BodyText(s.isTranslated ? 'El precio depende del alcance del proyecto y de estos factores.' :
          'No figure is published, because the honest answer depends on the '
          'work. These are the things that move the number:',
        ),
        BulletList(copy?.moves ?? service.moves),
        const SizedBox(height: 8),
        BodyText(s.isTranslated ? 'Antes de empezar, recibirá por escrito el alcance del trabajo y el coste.' :
          'You get a written scope and cost before any work starts.',
        ),
        const SizedBox(height: 20),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: <Widget>[
            PrimaryButton(
              label: s.isTranslated ? 'Consultar sobre este servicio' : 'Discuss this service',
              onPressed: () => enquire(service.enquirySubject, service.name),
            ),
            OutlineButton(
              label: s.isTranslated ? 'Ver todos los servicios' : 'See all services',
              onPressed: () => go('/services'),
            ),
          ],
        ),
      ],
    );
  }
}

class SolutionsScreen extends StatelessWidget {
  const SolutionsScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    final es = copy.isTranslated;
    return PageBody(
      children: <Widget>[
        Eyebrow(copy.nav('solutions', 'Solutions')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.isTranslated ? 'Soluciones para su negocio' : 'How the ecosystem fits a real business',
        ),
        const SizedBox(height: 14),
        ServiceFinder(go: go),
        const SizedBox(height: 24),
        BodyText(es ? 'Este ejemplo muestra cómo podría avanzar un trabajo desde la consulta inicial hasta el seguimiento. El producto aún no está operativo.' :
          'One job, followed from the first enquiry to the follow-up. This is an '
          'illustration of the intended flow, not a live product.',
        ),
        SectionHeading(es ? 'Ejemplo de flujo de trabajo' : 'An illustrative workflow'),
        for (int i = 0; i < _workflow.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Container(
                  width: 26,
                  height: 26,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(color: goldOn(context).withAlpha(150)),
                  ),
                  child: Text(
                    '${i + 1}',
                    style: TextStyle(
                      color: goldOn(context),
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text(
                      es ? esWorkflow[i] : _workflow[i],
                      style: Theme.of(context).textTheme.bodyLarge,
                    ),
                  ),
                ),
              ],
            ),
          ),
        SectionHeading(es ? 'Supervisión humana' : 'Human oversight'),
        BulletList(es ? esOversight : oversightNotes),
        const SizedBox(height: 20),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: <Widget>[
            PrimaryButton(
              label: es ? 'Hablemos de su empresa' : 'Discuss your business',
              onPressed: () => go('/contact'),
            ),
            OutlineButton(
              label: es ? 'Ver sectores' : 'See the industries',
              onPressed: () => go('/industries'),
            ),
          ],
        ),
      ],
    );
  }
}

class IndustriesScreen extends StatelessWidget {
  const IndustriesScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    return PageBody(
      children: <Widget>[
        Eyebrow(copy.nav('industries', 'Industries')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.isTranslated ? 'Cualquier negocio. Toda ambición.' : 'Any business. Every ambition.',
        ),
        const SizedBox(height: 14),
        BodyText(copy.isTranslated
            ? 'Busque su sector o la tarea que quiere mejorar. Si no encuentra su negocio, cuéntenos qué necesita.'
            : 'Search by industry or task. If your business is missing, tell us what you need.'),
        const SizedBox(height: 12),
        IndustryDirectory(go: go),
        const SizedBox(height: 16),
        PrimaryButton(
          label: copy.isTranslated ? 'Describa su negocio' : 'Describe your business',
          onPressed: () => go('/contact'),
        ),
      ],
    );
  }
}

class PortfolioScreen extends StatelessWidget {
  const PortfolioScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    final translated = copy.concepts;
    return PageBody(
      children: <Widget>[
        Eyebrow(copy.nav('portfolio', 'Portfolio')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.heading('portfolio', 'Design concepts'),
        ),
        const SizedBox(height: 14),
        BodyText(copy.isTranslated ? 'Estos diseños son ejemplos de lo que podemos crear. No representan trabajos entregados a clientes.' :
          'Everything below is original design concept work, not delivered '
          'client projects. They show the standard of craft you can expect, and '
          'they are labelled as concepts rather than presented as a client list.',
        ),
        const SizedBox(height: 12),
        for (final (index, concept) in portfolioConcepts.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Panel(
              actionLabel: copy.isTranslated ? 'Ver servicio de ${translated?[index].title ?? concept.name}' : 'View service for ${concept.name}',
              onTap: () => go('/services/${concept.serviceSlug}'),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  StageBadge(copy.isTranslated ? 'Concepto de diseño' : concept.kind),
                  const SizedBox(height: 10),
                  Text(
                    translated?[index].title ?? concept.name,
                    style: Theme.of(context)
                        .textTheme
                        .titleMedium
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    translated?[index].caption ?? concept.description,
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 16),
        PrimaryButton(
          label: copy.action('buildMine', 'Build something like this'),
          onPressed: () => go('/contact'),
        ),
      ],
    );
  }
}

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final es = s.isSpanish;
    final paragraphs = es ? esAbout : aboutParagraphs;
    return PageBody(
      maxWidth: 800,
      children: <Widget>[
        Eyebrow(s.local('nav.about', es ? 'Sobre TrillionAI Tech' : 'About TrillionAI Tech')),
        const SizedBox(height: 12),
        _PageHeading(s.local('hero.appforgeTagline', es ? 'Sitios web y aplicaciones para pequeñas empresas'
            : 'Websites and apps for small businesses')),
        const SizedBox(height: 16),
        BodyText(s.hasLandingPack
            ? "TrillionAI Tech · Palmerston North, New Zealand. ${s.local('about.intro', paragraphs.first)}"
            : paragraphs.first),
        SectionHeading(s.local('nav.portfolio', es ? 'Un ejemplo de un taller de reparaciones' : 'An example from a repair shop')),
        BodyText(s.local('about.repair', paragraphs[1])),
        SectionHeading(s.local('nav.products', es ? '¿Qué ofrecemos hoy?' : 'What’s available today?')),
        BodyText(s.hasLandingPack
            ? "${s.local('about.stage', paragraphs[2])} ${s.local('plan.closed', '')}"
            : paragraphs[2]),
        const SizedBox(height: 6),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            onPressed: () => go('/products'),
            icon: const Icon(Icons.arrow_forward, size: 18),
            label: Text(s.local('about.compare', es ? 'Comparar precios de productos' : 'Compare product prices')),
          ),
        ),
        SectionHeading(s.local('nav.contact', es ? '¿Cómo empezar?' : 'How do I get started?')),
        BodyText(s.local('hero.attention1', paragraphs[3])),
        const SizedBox(height: 12),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: <Widget>[
            PrimaryButton(
              label: s.local('about.tell', es ? 'Cuéntenos su idea' : 'Tell us about your project'),
              onPressed: () => go('/contact'),
            ),
            OutlineButton(
              label: s.local('action.allServices', es ? 'Ver servicios' : 'Explore our services'),
              onPressed: () => go('/services'),
            ),
          ],
        ),
      ],
    );
  }
}

class FaqScreen extends StatelessWidget {
  const FaqScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    final translated = copy.faqs;
    return PageBody(
      children: <Widget>[
        Eyebrow(copy.nav('faq', 'FAQ')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.pageTitle('faq', 'Questions, answered honestly'),
        ),
        const SizedBox(height: 18),
        for (final (index, faq) in faqs.indexed)
          Theme(
            data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
            child: ExpansionTile(
              tilePadding: EdgeInsets.zero,
              childrenPadding: const EdgeInsets.only(bottom: 12),
              title: Text(
                translated?[index].question ?? faq.question,
                style: Theme.of(context)
                    .textTheme
                    .titleSmall
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              children: <Widget>[
                Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    translated?[index].answer ?? faq.answer,
                    style: Theme.of(context)
                        .textTheme
                        .bodyMedium
                        ?.copyWith(height: 1.55),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class ContactScreen extends StatelessWidget {
  const ContactScreen({super.key, required this.enquire, this.reviewBrief});

  final ReviewBrief? reviewBrief;

  final EnquireCallback enquire;

  @override
  Widget build(BuildContext context) {
    final es = LocaleScope.stringsOf(context).isTranslated;
    return PageBody(
      maxWidth: 820,
      children: <Widget>[
        Eyebrow(es ? 'Contacto' : 'Contact'),
        const SizedBox(height: 10),
        _PageHeading(
          es ? 'Cuéntenos qué le frena' : 'Tell us what slows you down',
        ),
        const SizedBox(height: 14),
        BodyText(es ? '¿Qué quiere crear o mejorar? Describa su idea en unas frases.' :
          'Describe the job you are still doing twice, or the part of the day '
          'that takes too long. A short, plain description is more useful than a '
          'specification.',
        ),
        BodyText(es
            ? 'Para solicitar una consulta real, escríbanos directamente. La cita solo queda reservada cuando se la confirmemos. El formulario de prueba solo admite datos ficticios y no envía correos.'
            : 'Email us directly to request a consultation. No time is reserved until we confirm it with you. The test form is for fictional details only and sends no email.',
        ),
        const SizedBox(height: 16),
        PrimaryButton(
          label: es ? 'Enviar una consulta' : 'Send an enquiry',
          onPressed: () => enquire('not-sure', es ? 'Consulta general' : 'Not sure yet'),
        ),
        if (reviewBrief != null) ...[
          SectionHeading(es ? 'Prepare su proyecto' : 'Make a project brief'),
          BodyText(es
              ? 'Elija un servicio y la etapa de su proyecto para ver tres pasos prácticos.'
              : 'Choose a service and your starting point to get three practical next steps.'),
          const SizedBox(height: 12),
          Consultation(review: reviewBrief!),
        ],
        SectionHeading(es ? '¿Prefiere escribirnos directamente?' : 'Prefer to email us directly?'),
        const ContactEmail(email: publicEmail),
        const _PurchaseSupport(),
      ],
    );
  }
}

class _PurchaseSupport extends StatefulWidget {
  const _PurchaseSupport();

  @override
  State<_PurchaseSupport> createState() => _PurchaseSupportState();
}

class _PurchaseSupportState extends State<_PurchaseSupport> {
  bool _showAddress = false;

  @override
  Widget build(BuildContext context) {
    final es = LocaleScope.stringsOf(context).isSpanish;
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeading(es
            ? 'Ayuda con una compra anterior'
            : 'Help with a previous purchase'),
        BodyText(es
            ? 'Para consultar sobre un pedido o un reembolso, escriba directamente a soporte. No introduzca datos de su pedido en el formulario de prueba. Nunca envíe contraseñas ni datos de tarjetas.'
            : 'For help with an order or a refund, email support directly. Keep order details out of the test form. Never send passwords or card details.'),
        const ContactEmail(email: purchaseSupportEmail),
        const SizedBox(height: 8),
        Semantics(
          key: const ValueKey('refund-policy'),
          container: true,
          link: true,
          child: InkWell(
            onTap: () {
              // A browser can silently block a new tab. Keep a selectable
              // address available after every explicit activation.
              setState(() => _showAddress = true);
              openRefundPolicy();
            },
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.open_in_new, size: 18),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    es
                        ? 'Leer la política de reembolsos (se abre en otra pestaña)'
                        : 'Read the refund policy (opens in a new tab)',
                    style: theme.textTheme.bodyLarge?.copyWith(
                      decoration: TextDecoration.underline,
                    ),
                  ),
                ),
              ]),
            ),
          ),
        ),
        if (_showAddress) ...[
          Semantics(
            liveRegion: true,
            child: Text(es
                ? 'Si la pestaña no se abrió, copie esta dirección y ábrala en su navegador.'
                : 'If the tab did not open, copy this address into your browser.'),
          ),
          const SelectableText(refundPolicyUrl, key: ValueKey('refund-policy-url')),
        ],
      ],
    );
  }
}

class LegalScreen extends StatelessWidget {
  const LegalScreen.privacy({super.key}) : isPrivacy = true;
  const LegalScreen.terms({super.key}) : isPrivacy = false;

  final bool isPrivacy;

  @override
  Widget build(BuildContext context) {
    final es = LocaleScope.stringsOf(context).isSpanish;
    final sections = isPrivacy
        ? (es ? esPrivacySections : privacySections)
        : (es ? esTermsSections : termsSections);
    return PageBody(
      maxWidth: 820,
      children: <Widget>[
        Eyebrow(es ? (isPrivacy ? 'Privacidad' : 'Términos') : (isPrivacy ? 'Privacy' : 'Terms')),
        const SizedBox(height: 10),
        _PageHeading(
          isPrivacy
              ? (es ? 'Política de privacidad' : 'Privacy policy')
              : (es ? 'Términos de uso' : 'Terms of use'),
        ),
        const SizedBox(height: 14),
        BodyText(es
            ? 'Borrador. Esta página describe el funcionamiento actual del sitio. '
              'El titular de la empresa debe revisarla antes de su publicación.'
            : 'Draft. This page describes only what the website currently does and '
              'must be reviewed by the business owner before publication.'),
        for (final Section section in sections) ...<Widget>[
          SectionHeading(section.title),
          BodyText(section.body),
        ],
        SectionHeading(es ? 'Contacto' : 'Contact'),
        const ContactEmail(email: publicEmail),
      ],
    );
  }
}

class NotFoundScreen extends StatelessWidget {
  const NotFoundScreen({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final copy = LocaleScope.stringsOf(context);
    final es = copy.isTranslated;
    return PageBody(
      maxWidth: 720,
      children: <Widget>[
        Eyebrow(copy.heading('notFound', 'Not found')),
        const SizedBox(height: 10),
        _PageHeading(
          copy.heading('notFoundTitle', 'That page is not here'),
        ),
        const SizedBox(height: 14),
        BodyText(es ? 'Es posible que el enlace haya cambiado. Consulte las páginas de productos y servicios para continuar.' :
          'The address may have changed, or the link may be out of date. The '
          'products and services pages are the best place to start again.',
        ),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            PrimaryButton(
              label: copy.action('allProducts', 'All products'),
              onPressed: () => go('/products'),
            ),
            OutlineButton(
              label: copy.action('allServices', 'All services'),
              onPressed: () => go('/services'),
            ),
          ],
        ),
      ],
    );
  }
}
