import 'dart:convert';
import 'dart:math';
import 'package:flutter/material.dart';

import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';
import 'package:http/http.dart' as http;
import 'appearance.dart';
import 'catalogue_validation.dart';
import 'contact_email.dart';
import 'content.dart' show publicEmail;
import 'hero.dart';
import 'enquiry_receipt.dart';
import 'home_product_card.dart';
import 'plan_examples.dart';
import 'router.dart';

void main() => runApp(const FlagshipApp());

/// Fetch the catalogue and refuse anything unexpected.
///
/// Shared by the home page and the enquiry gate so both read the same
/// `acceptingEnquiries` flag. A catalogue that cannot be read throws, and the
/// caller treats that as closed.
Future<Map<String, dynamic>> loadCatalogue() async {
  final result =
      await http.get(endpoint('catalogue')).timeout(const Duration(seconds: 8));
  if (result.statusCode != 200) throw Exception('Catalogue unavailable');
  return validateCatalogue(jsonDecode(utf8.decode(result.bodyBytes)));
}

class FlagshipApp extends StatefulWidget {
  const FlagshipApp({super.key, this.emailOnly = false});
  /// Also allow an offline rehearsal of the hosted email handoff.
  final bool emailOnly;
  @override
  State<FlagshipApp> createState() => _FlagshipAppState();
}

class _FlagshipAppState extends State<FlagshipApp> {
  final _locale = LocaleController();
  bool get _emailOnly => widget.emailOnly || emailOnlyFor(Uri.base);

  final AppearanceController _appearance = AppearanceController();

  @override
  void initState() {
    super.initState();
    _locale.restore();
    _appearance.load();
    _appearance.addListener(_onAppearanceChanged);
    _router.addListener(_cancelPendingEnquiry);
  }

  void _onAppearanceChanged() => setState(() {});

  final GlobalKey<NavigatorState> _navigator = GlobalKey<NavigatorState>();

  /// Owns the current route and keeps the browser URL in step, so a deep link,
  /// a refresh and the back button all land on the same page.
  ///
  /// The delegate builds the Navigator with [_navigator], which is the key
  /// [_enquire] uses to reach the overlay.
  late final FlagshipRouterDelegate _router = FlagshipRouterDelegate(
    navigatorKey: _navigator,
    homeBuilder: (BuildContext context, ValueChanged<String> go) =>
        Flagship(go: go, onThemeToggle: _toggleTheme, enquire: _enquire,
            emailOnly: _emailOnly),
    enquire: _enquire,
    reviewBrief: (slug, name, draft) => _enquire(slug, name, draft),
    onThemeToggle: _toggleTheme,
  );

  /// The appearance lives above the router, so it survives navigation.
  void _toggleTheme() => _appearance.toggle();

  @override
  void dispose() {
    _appearance.removeListener(_onAppearanceChanged);
    _locale.dispose();
    _appearance.dispose();
    _router.dispose();
    super.dispose();
  }

  // Reject repeated taps while awaiting the availability check or dialog.
  Object? _pendingEnquiry;

  void _cancelPendingEnquiry() => _pendingEnquiry = null;

  /// Hosted enquiries never use the test intake API. On loopback the
  /// catalogue still has to explicitly allow the test form.
  Future<void> _enquire(String slug, String name, [String draft = '']) async {
    if (_pendingEnquiry != null) return;
    final request = Object();
    _pendingEnquiry = request;
    try {
      await _showEnquiry(slug, name, request, draft);
    } finally {
      if (_pendingEnquiry == request) _pendingEnquiry = null;
    }
  }

  Future<void> _showEnquiry(String slug, String name, Object request, String draft) async {
    if (_emailOnly) {
      final overlay = _navigator.currentState?.overlay?.context;
      if (overlay == null) return;
      await showDialog<void>(
        context: overlay,
        builder: (_) => PublicEnquiry(
          topic: slug == 'not-sure' ? null : name,
          brief: draft,
        ),
      );
      return;
    }
    Map<String, dynamic>? data;
    try {
      data = await loadCatalogue();
    } catch (_) {
      /* Unreadable catalogue is treated as closed. */
    }
    if (!mounted || _pendingEnquiry != request) return;
    final BuildContext? context = _navigator.currentState?.overlay?.context;
    if (context == null) return;
    if (data != null && data['acceptingEnquiries'] == true &&
        (data['enquirySubjects'] as List).contains(slug)) {
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (_) => Enquiry(slug, name, initialBrief: draft),
      );
    } else {
      await showDialog<void>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: Text(name),
          scrollable: true,
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(LocaleScope.stringsOf(dialog).isTranslated
                  ? 'Las consultas no están disponibles en esta vista previa. El formulario no recopilará datos. Para una consulta real, escríbanos por correo.'
                  : 'Enquiries are not available on this preview. The form will not collect any details. For a real enquiry, email us directly.'),
              const SizedBox(height: 12),
              const ContactEmail(email: publicEmail),
            ],
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(dialog),
                child: Text(LocaleScope.stringsOf(dialog).action('close', 'Close')))
          ],
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) => LocaleScope(
        controller: _locale,
        child: MaterialApp.router(
          debugShowCheckedModeBanner: false,
          // Keep the navigator and overlay themes stable through a language
          // switch. A captured sheet can outlive the locale it was opened in.
          // Keep Roboto first and supply only its missing glyphs locally.
          builder: (context, child) {
            final theme = Theme.of(context);
            const fallback = ['TrillionGlobal'];
            return Theme(
              data: theme.copyWith(
                textTheme: theme.textTheme.apply(fontFamilyFallback: fallback),
                primaryTextTheme: theme.primaryTextTheme.apply(fontFamilyFallback: fallback),
              ),
              child: child!,
            );
          },
        theme: ThemeData.light().copyWith(
            colorScheme: const ColorScheme.light(primary: Color(0xff72500f)),
            scaffoldBackgroundColor: const Color(0xfff7f4ed)),
        darkTheme: ThemeData.dark().copyWith(
            colorScheme: const ColorScheme.dark(primary: Color(0xffedbc57)),
            scaffoldBackgroundColor: const Color(0xff061121)),
        themeMode: _appearance.isDark ? ThemeMode.dark : ThemeMode.light,
          routerDelegate: _router,
          routeInformationParser: const PathInformationParser(),
        ),
      );
}

String freshId() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final h = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return [
    h.substring(0, 8),
    h.substring(8, 12),
    h.substring(12, 16),
    h.substring(16, 20),
    h.substring(20)
  ].join('-');
}

Uri endpoint(String path) => Uri.base.resolve('/api/v1/$path');

/// Navigation used when [Flagship] is built without a router.
///
/// The widget tests build it directly, so `go` stays optional and defaults to
/// doing nothing rather than breaking those call sites.
void _noopGo(String path) {}

class Flagship extends StatefulWidget {
  final VoidCallback? onThemeToggle;

  /// Navigate to a route. A hero tile opens the product page it names.
  final ValueChanged<String> go;

  final SiteEnquire? enquire;
  final bool emailOnly;

  const Flagship({super.key, this.onThemeToggle, this.enquire, this.go = _noopGo,
      this.emailOnly = false});
  @override
  State<Flagship> createState() => _FlagshipState();
}

class _FlagshipState extends State<Flagship> {
  Future<Map<String, dynamic>> load() => loadCatalogue();

  late Future<Map<String, dynamic>> response = load();
  final catalogue = GlobalKey();
  final productKeys = {for (final slug in productSlugs) slug: GlobalKey()};

  void explore([String? slug]) {
    final target = productKeys[slug]?.currentContext ?? catalogue.currentContext;
    if (target != null) {
      Scrollable.ensureVisible(target,
          duration: const Duration(milliseconds: 300));
    }
  }

  /// The home page. The header, footer and route frame belong to
  /// [SiteShell], so this returns content only — no Scaffold and no
  /// scroll view of its own.
  ///
  /// The hero is full-bleed: it sits outside the 1200px reading column and its
  /// outer padding so the alpine artwork runs edge to edge. Everything below it
  /// stays inside the constrained column.
  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          HeroPanel(
              onExplore: explore,
              onProduct: (String slug) => widget.go('/products/$slug'),
              onBuild: () => widget.go('/contact')),
          const SizedBox(height: 58),
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1200),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(LocaleScope.stringsOf(context).local('nav.products',
                            LocaleScope.stringsOf(context).isTranslated ? 'Productos y disponibilidad' : 'Products and availability'),
                        key: catalogue,
                        style: Theme.of(context).textTheme.headlineSmall),
                    Text(LocaleScope.stringsOf(context).local('plan.closed',
                        LocaleScope.stringsOf(context).isTranslated ? 'No se aceptan compras. No hay fechas de lanzamiento confirmadas.' : 'Purchases are closed. No launch dates have been set.')),
                    const SizedBox(height: 20),
                    FutureBuilder<Map<String, dynamic>>(
                        future: response,
                        builder: (context, snapshot) {
                          if (snapshot.connectionState != ConnectionState.done) {
                            return const LinearProgressIndicator();
                          }
                          if (snapshot.hasError || !snapshot.hasData) {
                            final es = LocaleScope.stringsOf(context).isTranslated;
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Semantics(
                                  liveRegion: true,
                                  child: Text(es
                                      ? 'No se pudo comprobar la disponibilidad. Puede consultar las descripciones de los productos.'
                                      : 'We could not check availability. You can still read about the products.'),
                                ),
                                const SizedBox(height: 12),
                                Wrap(spacing: 12, runSpacing: 8, children: [
                                  OutlinedButton(
                                    onPressed: () => setState(() { response = load(); }),
                                    child: Text(es ? 'Volver a cargar productos' : 'Retry loading products'),
                                  ),
                                  TextButton(
                                    onPressed: () => widget.go('/products'),
                                    child: Text(es ? 'Ver productos' : 'Browse products'),
                                  ),
                                ]),
                              ],
                            );
                          }
                          final data = snapshot.requireData;
                          return LayoutBuilder(builder: (context, box) {
                            final columns =
                                box.maxWidth >= 960 ? 3 : box.maxWidth >= 640 ? 2 : 1;
                            final width = (box.maxWidth - 16 * (columns - 1)) / columns;
                            return Wrap(spacing: 16, runSpacing: 16, children: [
                              for (final item in data['products'] as List)
                                SizedBox(
                                    key: productKeys[item['slug']],
                                    width: width,
                                    child: HomeProductCard(
                                      slug: item['slug'],
                                      name: item['name'],
                                      tagline: item['tagline'],
                                      stage: item['stage'],
                                      onView: () => widget.go('/products/${item["slug"]}'),
                                      onInterest: (widget.emailOnly || data['acceptingEnquiries'] == true) && widget.enquire != null
                                          ? () => widget.enquire!(item['slug'], item['name'])
                                          : null,
                                    )),
                            ]);
                          });
                        }),
                    const SizedBox(height: 40),
                    PlanExamples(go: widget.go),
                  ],
                ),
              ),
            ),
          ),
        ],
      );
}

class BrandBar extends StatelessWidget {
  final VoidCallback? onThemeToggle;
  const BrandBar({super.key, this.onThemeToggle});
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final wide = box.maxWidth >= 976 &&
            MediaQuery.textScalerOf(context).scale(16) <= 20;
        return Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: 16,
            runSpacing: 12,
            children: [
              Row(mainAxisSize: MainAxisSize.min, children: [
                Image.asset('assets/brand/monogram.png',
                    width: 44, height: 42, excludeFromSemantics: true),
                const SizedBox(width: 10),
                Flexible(
                    child: Text('TRILLIONAI TECH / NEW ZEALAND',
                        style: TextStyle(
                            letterSpacing: 1.8,
                            color: Theme.of(context).colorScheme.primary,
                            fontWeight: FontWeight.w700))),
              ]),
              if (wide)
                const Text(
                    'Create. Build. Manage. Automate. Market. Protect. Grow.'),
              if (onThemeToggle != null)
                IconButton(
                    onPressed: onThemeToggle,
                    tooltip: 'Switch between light and dark appearance',
                    icon: Icon(Theme.of(context).brightness == Brightness.dark
                        ? Icons.light_mode
                        : Icons.dark_mode)),
            ]);
      });
}

class Enquiry extends StatefulWidget {
  final String slug, name;
  final http.Client? client;
  final String initialBrief;
  const Enquiry(this.slug, this.name,
      {super.key, this.client, this.initialBrief = ''});
  @override
  State<Enquiry> createState() => _EnquiryState();
}

class _EnquiryState extends State<Enquiry> {
  final email = TextEditingController();
  late final brief = TextEditingController(text: widget.initialBrief);
  bool reply = false, marketing = false, busy = false;
  String? status, previous, id;
  @override
  void dispose() {
    email.dispose();
    brief.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (busy || !reply) return;
    final SiteStrings s = LocaleScope.stringsOf(context);
    // Flutter counts graphemes for maxLength. Node validates UTF-16 length.
    if (brief.text.trim().length > 2000) {
      setState(() {
        status = s.isSpanish
            ? 'Acorte su consulta. Algunos símbolos ocupan más espacio.'
            : 'Shorten your brief. Some symbols take up extra space.';
      });
      return;
    }
    final values = {
      'email': email.text.trim(),
      'brief': brief.text.trim(),
      'product': widget.slug,
      'reply': true,
      'marketing': marketing
    };
    final payload = jsonEncode(values);
    if (payload != previous) {
      previous = payload;
      id = freshId();
    }
    setState(() {
      busy = true;
      status = null;
    });
    try {
      final post = widget.client?.post ?? http.post;
      final result = await post(endpoint('enquiries'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({...values, 'requestId': id}))
          .timeout(const Duration(seconds: 12));
      if (!mounted) return;
      final receipt = confirmedReceipt(result.statusCode, result.body);
      if (receipt != null) {
        final messenger = ScaffoldMessenger.of(context);
        Navigator.of(context).pop();
        messenger.showSnackBar(SnackBar(
            content: Text(s
                .enquiry('success', 'Enquiry recorded. Reference {receipt}')
                .replaceAll('{receipt}', receipt))));
        return;
      }
      // Only an explicit conflict proves this ID belongs to another payload.
      // Keep it on network errors so a retry can recover the original receipt.
      if (result.statusCode == 409) previous = null;
      status = switch (result.statusCode) {
        409 => s.enquiry('err409',
            'This reference belongs to a different enquiry. Review your details and submit again for a new reference.'),
        413 => s.isSpanish
            ? 'Acorte su consulta. Algunos símbolos ocupan más espacio.'
            : 'Shorten your brief. Some symbols take up extra space.',
        422 => s.enquiry('err422',
            'Check your email and enter at least 10 characters in your brief.'),
        429 => s.enquiry(
            'err429', 'Request limit reached. Please wait before retrying.'),
        _ => s.enquiry('errUnconfirmed',
            'Receipt unconfirmed. Retry without changing your details.'),
      };
    } catch (_) {
      status = s.enquiry('errNetwork', 'Connection interrupted. Retry without changing your details.');
    } finally {
      if (mounted) {
        setState(() {
          busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => PopScope<void>(
      canPop: !busy,
      child: AlertDialog(
        title: Text(widget.name),
        content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(LocaleScope.stringsOf(context).enquiry('localOnly', 'Local testing only. Use fictional details. No email is sent.')),
          TextField(
              controller: email,
              enabled: !busy,
              maxLength: 254,
              keyboardType: TextInputType.emailAddress,
              decoration: InputDecoration(labelText: LocaleScope.stringsOf(context).enquiry('email', 'Email'))),
          TextField(
              controller: brief,
              enabled: !busy,
              maxLength: 2000,
              maxLines: 4,
              decoration: InputDecoration(
                  labelText: LocaleScope.stringsOf(context).enquiry(
                      'message', 'What would you like to build?'))),
          CheckboxListTile(
              key: const ValueKey('reply-consent'),
              value: reply,
              onChanged: busy
                  ? null
                  : (v) => setState(() {
                        reply = v ?? false;
                      }),
              title: Text(LocaleScope.stringsOf(context).enquiry('consent', 'You may reply about this enquiry only.'))),
          CheckboxListTile(
              key: const ValueKey('marketing-consent'),
              value: marketing,
              onChanged: busy
                  ? null
                  : (v) => setState(() => marketing = v ?? false),
              title: Text(LocaleScope.stringsOf(context).enquiry(
                  'marketing', 'Send me occasional TrillionAI Tech updates (optional).'))),
          if (status != null)
            Semantics(liveRegion: true, child: Text(status!)),
        ])),
        actions: [
          TextButton(
              onPressed: busy ? null : () => Navigator.pop(context),
              child: Text(LocaleScope.stringsOf(context).action('cancel', 'Cancel'))),
          FilledButton(
              onPressed: reply && !busy ? submit : null,
              child: Text(busy ? LocaleScope.stringsOf(context).action('recording', 'Recording…') : LocaleScope.stringsOf(context).action('record', 'Record enquiry'))),
        ],
      ),
    );
}
