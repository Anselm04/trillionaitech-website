import 'dart:convert';
import 'dart:math';
import 'package:flutter/material.dart';

import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';
import 'package:http/http.dart' as http;
import 'appearance.dart';
import 'hero.dart';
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
  final data = jsonDecode(utf8.decode(result.bodyBytes)) as Map<String, dynamic>;
  if (data['version'] != 1 ||
      data['products'] is! List ||
      data['products'].length != 9 ||
      data['checkout'] != false) {
    throw const FormatException('Unexpected catalogue');
  }
  return data;
}

class FlagshipApp extends StatefulWidget {
  const FlagshipApp({super.key});
  @override
  State<FlagshipApp> createState() => _FlagshipAppState();
}

class _FlagshipAppState extends State<FlagshipApp> {
  final _locale = LocaleController();

  final AppearanceController _appearance = AppearanceController();

  @override
  void initState() {
    super.initState();
    _locale.restore();
    _appearance.load();
    _appearance.addListener(_onAppearanceChanged);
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
        Flagship(go: go, onThemeToggle: _toggleTheme),
    enquire: _enquire,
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

  /// Open the enquiry form for a product or service.
  ///
  /// The gate is the catalogue's own `acceptingEnquiries` flag. If it is not
  /// true, nothing is collected and the visitor is told so plainly.
  Future<void> _enquire(String slug, String name) async {
    Map<String, dynamic>? data;
    try {
      data = await loadCatalogue();
    } catch (_) {
      /* Unreadable catalogue is treated as closed. */
    }
    final BuildContext? context = _navigator.currentState?.overlay?.context;
    if (context == null) return;
    if (data?['acceptingEnquiries'] == true) {
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (_) => Enquiry(slug, name),
      );
    } else {
      await showDialog<void>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: Text(name),
          content: Text(LocaleScope.stringsOf(dialog).isTranslated ? 'Las consultas no están disponibles en esta vista previa. No se recopilarán datos. Explore los productos en desarrollo.' :
              'Enquiries are not available on this preview. No information will be collected. Explore the products to learn what is in development.'),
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

  const Flagship({super.key, this.onThemeToggle, this.go = _noopGo});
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

  Future<void> buildBusiness() async {
    Map<String, dynamic>? data;
    try {
      data = await response;
    } catch (_) {
      /* Closed when unconfirmed. */
    }
    if (!mounted) return;
    if (data?['acceptingEnquiries'] == true) {
      await showDialog<void>(
          context: context,
          barrierDismissible: false,
          builder: (_) => const Enquiry('appforge', 'AppForge'));
    } else {
      await showDialog<void>(
          context: context,
          builder: (dialog) => AlertDialog(
                title: Text(LocaleScope.stringsOf(dialog).hero('primaryCta', 'Build My Business')),
                content: Text(LocaleScope.stringsOf(dialog).isTranslated ? 'Las consultas no están disponibles en esta vista previa. No se recopilarán datos. Explore los productos en desarrollo.' :
                    'Enquiries are not available on this preview. No information will be collected. Explore the products to learn what is in development.'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(dialog),
                      child: Text(LocaleScope.stringsOf(dialog).action('close', 'Close')))
                ],
              ));
    }
  }

  /// The home page. The header, footer and route frame belong to
  /// [SiteShell], so this returns content only — no Scaffold and no
  /// scroll view of its own.
  @override
  Widget build(BuildContext context) => Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1200),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                HeroPanel(
                    onExplore: explore,
                    onProduct: (String slug) => widget.go('/products/$slug'),
                    onBuild: buildBusiness),
                const SizedBox(height: 58),
                Text('Products and availability',
                    key: catalogue,
                    style: Theme.of(context).textTheme.headlineSmall),
                const Text('Purchases are closed. No launch dates have been set.'),
                const SizedBox(height: 20),
                FutureBuilder<Map<String, dynamic>>(
                    future: response,
                    builder: (context, snapshot) {
                      if (snapshot.hasError) {
                        return OutlinedButton(
                            onPressed: () => setState(() {
                                  response = load();
                                }),
                            child: const Text('Retry loading products'));
                      }
                      if (!snapshot.hasData) {
                        return const LinearProgressIndicator();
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
                                child: Card(
                                    color: Theme.of(context).brightness ==
                                            Brightness.dark
                                        ? const Color(0xff102239)
                                        : Colors.white,
                                    margin: EdgeInsets.zero,
                                    child: Padding(
                                        padding: const EdgeInsets.all(20),
                                        child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              ClipRRect(
                                                  borderRadius:
                                                      BorderRadius.circular(10),
                                                  child: AspectRatio(
                                                      aspectRatio: 1376 / 768,
                                                      child: Image.asset(
                                                          "assets/cards/${item['slug']}.jpg",
                                                          fit: BoxFit.cover,
                                                          excludeFromSemantics:
                                                              true,
                                                          errorBuilder:
                                                              (_, __, ___) =>
                                                                  const ColoredBox(
                                                                      color: Color(
                                                                          0xff061121))))),
                                              const SizedBox(height: 16),
                                              Text(item['name'],
                                                  style: Theme.of(context)
                                                      .textTheme
                                                      .titleLarge),
                                              const SizedBox(height: 12),
                                              Text(item['tagline']),
                                              const SizedBox(height: 16),
                                              Text(
                                                  item['stage'] == 'planned'
                                                      ? 'Planned'
                                                      : 'In development',
                                                  style: TextStyle(
                                                      color: Theme.of(context)
                                                          .colorScheme
                                                          .primary)),
                                              if (data['acceptingEnquiries'] ==
                                                  true)
                                                TextButton(
                                                    onPressed: () =>
                                                        showDialog<void>(
                                                            context: context,
                                                            barrierDismissible:
                                                                false,
                                                            builder: (_) =>
                                                                Enquiry(
                                                                    item['slug'],
                                                                    item['name'])),
                                                    child: const Text(
                                                        'Register interest')),
                                            ]))))
                        ]);
                      });
                    }),
              ],
            ),
          ),
        ),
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
  const Enquiry(this.slug, this.name, {super.key});
  @override
  State<Enquiry> createState() => _EnquiryState();
}

class _EnquiryState extends State<Enquiry> {
  final email = TextEditingController(), brief = TextEditingController();
  bool reply = false, busy = false;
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
    final values = {
      'email': email.text.trim(),
      'brief': brief.text.trim(),
      'product': widget.slug,
      'reply': true,
      'marketing': false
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
      final result = await http
          .post(endpoint('enquiries'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({...values, 'requestId': id}))
          .timeout(const Duration(seconds: 12));
      if (!mounted) return;
      if (result.statusCode == 202) {
        final body = jsonDecode(result.body);
        if (body['status'] == 'recorded' && body['receipt'] is String) {
          final messenger = ScaffoldMessenger.of(context);
          Navigator.of(context).pop();
          messenger.showSnackBar(SnackBar(
              content: Text(s
                  .enquiry('success', 'Enquiry recorded. Reference {receipt}')
                  .replaceAll('{receipt}', '${body["receipt"]}'))));
          return;
        }
      }
      status = switch (result.statusCode) {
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
  Widget build(BuildContext context) => AlertDialog(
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
              value: reply,
              onChanged: busy
                  ? null
                  : (v) => setState(() {
                        reply = v ?? false;
                      }),
              title: Text(LocaleScope.stringsOf(context).enquiry('consent', 'You may reply about this enquiry only.'))),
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
      );
}
