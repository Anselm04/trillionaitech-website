import 'package:flutter/material.dart';

import 'ai_consultant.dart';
import 'content.dart' show productBySlug;
import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';

const productSlugs = ['appforge','marketing','manager','testlab','trillionengine',
  'audit','observability','education','trillionos-security'];

/// The colours of one appearance of the hero.
///
/// The day palette is the warm ivory daylight theme the site opens with: navy
/// ink on ivory, deep gold for accents, and the alpine artwork shown in natural
/// daylight instead of behind a navy panel. The night palette is the original
/// midnight navy, kept for visitors who choose it.
class _Palette {
  const _Palette({
    required this.canvas,
    required this.washColors,
    required this.scrim,
    required this.ink,
    required this.body,
    required this.gold,
    required this.goldFill,
    required this.onGoldFill,
    required this.tile,
    required this.tileEdge,
    required this.tileText,
    required this.tileMuted,
    required this.core,
    required this.coreEdge,
    required this.coreText,
    required this.trace,
    required this.traceGlow,
    required this.shadow,
    required this.outline,
    required this.outlineText,
  });

  final Color canvas;
  final List<Color> washColors;
  final Color scrim;
  final Color ink;
  final Color body;
  final Color gold;
  final Color goldFill;
  final Color onGoldFill;
  final Color tile;
  final Color tileEdge;
  final Color tileText;
  final Color tileMuted;
  final Color core;
  final Color coreEdge;
  final Color coreText;
  final Color trace;
  final Color traceGlow;
  final Color shadow;
  final Color outline;
  final Color outlineText;

  static const _Palette day = _Palette(
    canvas: Color(0xFFFBF6EC),
    // Keep the texture behind the type. The summit and lake on the right
    // get the original image, with no full-screen colour overlay.
    washColors: <Color>[Color(0xE4FBF6EC), Color(0xC9FBF6EC),
      Color(0xBFFBF6EC), Color(0x00FBF6EC)],
    scrim: Color(0xCEFBF6EC),
    ink: Color(0xFF0E1F33),
    body: Color(0xFF203146),
    gold: Color(0xFF513409),
    goldFill: Color(0xFFEDBC57),
    onGoldFill: Color(0xFF061121),
    tile: Color(0xC9FFFDF8),
    tileEdge: Color(0x66B8862B),
    tileText: Color(0xFF0E1F33),
    tileMuted: Color(0xFF29374A),
    core: Color(0xFF72500F),
    coreEdge: Color(0xFF7A4F13),
    coreText: Color(0xFFFFF7EB),
    trace: Color(0x99B8862B),
    traceGlow: Color(0x33EDBC57),
    shadow: Color(0x0F0E1F33),
    outline: Color(0x99B8862B),
    outlineText: Color(0xFF0E1F33),
  );

  static const _Palette night = _Palette(
    canvas: Color(0xFF061121),
    washColors: <Color>[Color(0xE0061121), Color(0xD8061121),
      Color(0xD2061121), Color(0x00061121)],
    scrim: Color(0xD6061121),
    ink: Colors.white,
    body: Color(0xFFE3E7ED),
    gold: Color(0xFFEDBC57),
    goldFill: Color(0xFFEDBC57),
    onGoldFill: Color(0xFF061121),
    tile: Color(0xCD112942),
    tileEdge: Color(0x70EDBC57),
    tileText: Colors.white,
    tileMuted: Color(0xFFE3E7ED),
    core: Color(0xFF705017),
    coreEdge: Color(0x70EDBC57),
    coreText: Colors.white,
    trace: Color(0x66EDBC57),
    traceGlow: Color(0x22EDBC57),
    shadow: Color(0x33000000),
    outline: Color(0xB3FFFFFF),
    outlineText: Colors.white,
  );

  static _Palette of(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark ? night : day;
}

class HeroPanel extends StatelessWidget {
  final VoidCallback onExplore, onBuild;
  final ValueChanged<String> onProduct;
  const HeroPanel({super.key, required this.onExplore, required this.onBuild,
    required this.onProduct});

  Widget _copy(BuildContext context, bool compact, _Palette p) =>
      _copyFor(context, LocaleScope.stringsOf(context), compact, p);

  /// The hero copy for one language.
  ///
  /// English is passed in at each call site rather than duplicated in a
  /// translation file, so a missing Spanish line shows the English sentence
  /// instead of a blank. The brand identifier and the product names are not
  /// translated: they are identifiers, and translating them would make the page
  /// disagree with the catalogue.
  Widget _copyFor(BuildContext context, SiteStrings s, bool compact, _Palette p) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Row(mainAxisSize: MainAxisSize.min, children: [
        Image.asset('assets/brand/monogram.png', width: 26, height: 24,
          excludeFromSemantics: true),
        const SizedBox(width: 10),
        Flexible(
          child: Text('TRILLIONAI TECH / NEW ZEALAND',
            style: TextStyle(color: p.gold, letterSpacing: 2, fontWeight: FontWeight.bold,
              fontSize: compact ? 11 : 13)),
        ),
      ]),
      const SizedBox(height: 18),
      Text(s.hero('vision', 'Our vision for the future'),
        style: TextStyle(color: p.ink, fontSize: 16, fontWeight: FontWeight.w600)),
      const SizedBox(height: 8),
      Text('${s.hero('attention1', 'You describe your dream business.')}\n${s.hero('attention2', 'Our AI builds it, runs it and grows it.')}',
        style: TextStyle(color: p.gold, fontSize: compact ? 22 : 27,
          fontWeight: FontWeight.w700, height: 1.25)),
      SizedBox(height: compact ? 22 : 16),
      Semantics(header: true, child: Text('${s.hero('headline1', 'Any business.')}\n${s.hero('headline2', 'Every ambition.')}',
        style: TextStyle(color: p.ink, fontSize: compact ? 34 : 52,
          height: 1.06, fontWeight: FontWeight.w800))),
      Text(s.hero('headlineItalic', 'One intelligent ecosystem.'),
        style: TextStyle(color: p.ink, fontSize: compact ? 29 : 43,
          height: 1.12, fontFamily: 'serif', fontFamilyFallback: const ['TrillionGlobal'], fontStyle: FontStyle.italic)),
      SizedBox(height: compact ? 22 : 16),
      Text(s.hero('supporting', 'We’re developing tools to help you turn a business idea into a website, reach customers and manage everyday tasks.'),
        style: TextStyle(color: p.body, fontSize: 17, height: 1.5)),
      SizedBox(height: compact ? 20 : 14),
      Text(s.hero('closing', 'From your first idea to a global enterprise.'),
        style: TextStyle(color: p.gold, fontWeight: FontWeight.w700)),
      SizedBox(height: compact ? 20 : 14),
      Text(s.hero('preview', 'You can plan on this device or ask our AI about your project. No automatic build starts here.'),
        style: TextStyle(color: p.body, fontSize: 15, height: 1.4)),
      const SizedBox(height: 18),
      Wrap(spacing: 12, runSpacing: 12, children: [
        FilledButton(onPressed: onBuild,
          style: FilledButton.styleFrom(backgroundColor: p.goldFill, foregroundColor: p.onGoldFill,
            minimumSize: const Size(0, 52),
            padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 16),
            textStyle: const TextStyle(fontFamilyFallback: ['TrillionGlobal'], fontSize: 16, fontWeight: FontWeight.w600)),
          child: Text(s.hero('primaryCta', 'Build My Business'))),
        OutlinedButton(onPressed: onExplore,
          style: OutlinedButton.styleFrom(foregroundColor: p.outlineText,
            side: BorderSide(color: p.outline), minimumSize: const Size(0, 52),
            padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 16),
            textStyle: const TextStyle(fontFamilyFallback: ['TrillionGlobal'], fontSize: 16, fontWeight: FontWeight.w600)),
          child: Text(s.hero('secondaryCta', 'Explore the Ecosystem'))),
        TextButton(
          key: const ValueKey('talk-to-ai'),
          onPressed: () => showAIConsultant(context),
          style: TextButton.styleFrom(foregroundColor: p.gold, minimumSize: const Size(0, 52),
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
            textStyle: const TextStyle(fontFamilyFallback: ['TrillionGlobal'], fontSize: 16, fontWeight: FontWeight.w600)),
          child: Text(s.hero('talk', s.isSpanish ? 'Hablar con nuestra IA' : 'Talk to Our AI')),
        ),
      ]),
    ],
  );

  String _stage(SiteStrings s, String slug) {
    final product = productBySlug(slug)!;
    return s.status(
      product.stage == 'planned' ? 'planned' : 'inDevelopment',
      product.stageLabel,
    );
  }

  Widget _tile(BuildContext context, SiteStrings s, String slug, String label, IconData icon,
      double width, double height, _Palette p) {
    final bool core = slug.isEmpty;
    return SizedBox(
      width: width,
      child: ConstrainedBox(
        constraints: BoxConstraints(minHeight: height),
        child: Material(
          color: core ? p.core : p.tile,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            key: ValueKey('hero-tile-$slug'),
            borderRadius: BorderRadius.circular(14),
            onTap: core ? onExplore : () => onProduct(slug),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
              decoration: BoxDecoration(
                border: Border.all(color: core ? p.coreEdge : p.tileEdge),
                borderRadius: BorderRadius.circular(14),
                boxShadow: <BoxShadow>[
                  BoxShadow(color: p.shadow, blurRadius: 16, offset: const Offset(0, 8)),
                ],
              ),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                if (core)
                  Image.asset('assets/brand/monogram.png', width: 32, height: 30,
                    excludeFromSemantics: true)
                else
                  Icon(icon, color: p.gold, size: 23),
                const SizedBox(height: 8),
                Text(label, textAlign: TextAlign.center,
                  style: TextStyle(color: core ? p.coreText : p.tileText,
                    fontWeight: FontWeight.w600)),
                if (!core)
                  Text(_stage(s, slug), textAlign: TextAlign.center,
                    style: TextStyle(color: p.tileMuted, fontSize: 11)),
              ]),
            ),
          ),
        ),
      ),
    );
  }

  Widget _appForge(BuildContext context, SiteStrings s, _Palette p) => Container(
    decoration: BoxDecoration(
      color: p.tile,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: p.tileEdge),
      boxShadow: <BoxShadow>[
        BoxShadow(color: p.shadow, blurRadius: 16, offset: const Offset(0, 8)),
      ],
    ),
    child: Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(14),
      child: ListTile(
        key: const ValueKey('hero-tile-appforge'),
        onTap: () => onProduct('appforge'),
        leading: Icon(Icons.code, color: p.gold),
        title: Text('AppForge', style: TextStyle(color: p.tileText, fontWeight: FontWeight.bold)),
        subtitle: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_stage(s, 'appforge'), style: TextStyle(color: p.gold)),
            Text(s.hero('appforgeTagline', 'Websites, apps and custom software'),
              style: TextStyle(color: p.tileMuted)),
          ],
        ),
        trailing: Icon(Icons.arrow_forward, color: p.gold),
      ),
    ),
  );

  Widget _network(BuildContext context, _Palette p) => LayoutBuilder(builder: (context, box) {
    final SiteStrings s = LocaleScope.stringsOf(context);
    final scale = MediaQuery.textScalerOf(context).scale(14);
    final columns = box.maxWidth >= 320 && scale <= 18 ? 3 : box.maxWidth >= 225 && scale <= 25 ? 2 : 1;
    final width = (box.maxWidth - (columns - 1) * 8) / columns;
    final height = 96 * (scale / 14);
    const tiles = <(String,String,IconData)>[
      ('marketing','Marketing',Icons.campaign_outlined),
      ('manager','Manager',Icons.work_outline),
      ('testlab','TestLab',Icons.science_outlined),
      ('trillionos-security','Security',Icons.shield_outlined),
      ('','Ecosystem-Core',Icons.hub_outlined),
      ('trillionengine','TrillionEngine',Icons.sports_esports_outlined),
      ('audit','Audit',Icons.fact_check_outlined),
      ('observability','Observability',Icons.monitor_heart_outlined),
      ('education','Education',Icons.school_outlined),
    ];
    Widget tile((String,String,IconData) t) =>
        _tile(context, s, t.$1, t.$2, t.$3, width, height, p);
    final Widget grid = columns == 3
      ? Stack(children: [
          Positioned.fill(child: CustomPaint(painter: _TracePainter(trace: p.trace, glow: p.traceGlow))),
          Column(children: [
            for (int row = 0; row < 3; row++) ...[
              if (row > 0) const SizedBox(height: 8),
              Row(children: [
                for (int col = 0; col < 3; col++) ...[
                  if (col > 0) const SizedBox(width: 8),
                  tile(tiles[row * 3 + col]),
                ],
              ]),
            ],
          ]),
        ])
      : Wrap(spacing: 8, runSpacing: 8, children: [for (final t in tiles) tile(t)]);
    return Column(children: [
      grid,
      const SizedBox(height: 14),
      _appForge(context, s, p),
    ]);
  });

  /// The full-bleed hero.
  ///
  /// On desktop the alpine artwork runs edge to edge with no boxed panel and
  /// no rounded inset, about 740px tall at 1333px wide and capped so it never
  /// becomes a wall on very large monitors. Phones and tablets keep a natural
  /// height so nothing is clipped and enlarged text still fits.
  @override
  Widget build(BuildContext context) {
    final _Palette p = _Palette.of(context);
    return LayoutBuilder(builder: (context, outer) {
      final double scale = MediaQuery.textScalerOf(context).scale(16);
      final bool wide = outer.maxWidth >= 920 && scale <= 20;
      final double minHeight =
          wide ? (outer.maxWidth * 0.555).clamp(560.0, 900.0) : 0.0;
      // The original ridge sits 17–34% down the photograph. Preserve that
      // band above the tiles, including when the phone layout grows taller
      // with translation or text scaling. Never stretch the photo.
      final photoHeight = outer.maxWidth.clamp(320.0, 660.0).toDouble();
      final copyEdge = wide
          ? (31 + ((outer.maxWidth - 110) * 5 / 9).clamp(0.0, 620.0)) / outer.maxWidth
          : 0.0;
      final rtl = Directionality.of(context) == TextDirection.rtl;
      return Stack(children: [
        Positioned.fill(child: ColoredBox(color: p.canvas)),
        Positioned(
          left: 0, right: 0, top: 0, bottom: wide ? 0 : null,
          height: wide ? null : photoHeight,
          child: Stack(fit: StackFit.expand, children: [
            Image.asset('assets/brand/hero.jpg',
              key: const ValueKey('hero-alpine-photo'),
              fit: BoxFit.cover,
              matchTextDirection: wide && rtl,
              alignment: wide ? const Alignment(1, -0.56) : const Alignment(0.61, -0.5),
              excludeFromSemantics: true),
            DecoratedBox(
              key: const ValueKey('hero-reading-gradient'),
              decoration: BoxDecoration(
                gradient: wide
                    ? LinearGradient(
                        colors: p.washColors,
                        stops: [0, copyEdge * 0.62, copyEdge, copyEdge + 0.13],
                        begin: AlignmentDirectional.centerStart,
                        end: AlignmentDirectional.centerEnd,
                      )
                    : LinearGradient(
                        colors: [p.canvas.withAlpha(0), p.canvas],
                        stops: const [0.50, 1],
                        begin: Alignment.topCenter, end: Alignment.bottomCenter,
                      ),
              ),
            ),
          ]),
        ),
        ConstrainedBox(
          constraints: BoxConstraints(minHeight: minHeight),
          child: Padding(
            padding: wide
                ? const EdgeInsets.symmetric(horizontal: 31, vertical: 16)
                : EdgeInsets.fromLTRB(20, photoHeight * 0.38, 20, 28),
            child: wide
              ? Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                  Expanded(
                    flex: 5,
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 620),
                        child: _copy(context, false, p),
                      ),
                    ),
                  ),
                  const SizedBox(width: 48),
                  Expanded(flex: 4, child: Padding(
                    padding: EdgeInsets.only(top: minHeight * 0.28),
                    child: _network(context, p),
                  )),
                ])
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(
                      key: const ValueKey('hero-phone-copy'),
                      width: double.infinity,
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: p.scrim,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: _copy(context, true, p),
                    ),
                  const SizedBox(height: 28),
                  _network(context, p),
                ]),
          ),
        ),
      ]);
    });
  }
}

/// Gold traces running from the Ecosystem-Core cell to the eight outer tiles.
class _TracePainter extends CustomPainter {
  const _TracePainter({required this.trace, required this.glow});
  final Color trace;
  final Color glow;

  @override
  void paint(Canvas canvas, Size size) {
    const double gap = 8;
    final double cellW = (size.width - 2 * gap) / 3;
    final double cellH = (size.height - 2 * gap) / 3;
    Offset centre(int row, int col) => Offset(
      col * (cellW + gap) + cellW / 2,
      row * (cellH + gap) + cellH / 2,
    );
    final Offset core = centre(1, 1);
    final Paint halo = Paint()
      ..color = glow
      ..strokeWidth = 5
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4);
    final Paint line = Paint()
      ..color = trace
      ..strokeWidth = 1.2
      ..strokeCap = StrokeCap.round;
    for (int row = 0; row < 3; row++) {
      for (int col = 0; col < 3; col++) {
        if (row == 1 && col == 1) continue;
        final Offset target = centre(row, col);
        canvas.drawLine(core, target, halo);
        canvas.drawLine(core, target, line);
      }
    }
  }

  @override
  bool shouldRepaint(_TracePainter old) => old.trace != trace || old.glow != glow;
}
