// One product card on the home page.
//
// The home page used to offer only the enquiry dialog, and the enquiry dialog is
// closed on this preview, so a visitor had no route from a product card to the
// product page. This card always offers that route, and offers the enquiry as a
// second, separate action only when the caller supplies one.
//
// Availability is never invented here. The caller passes the catalogue `stage`
// and the card renders the matching label from the shared strings, so a planned
// product cannot be shown as released and a product in development cannot be
// shown as available.

import 'package:flutter/material.dart';

import 'i18n/locale_scope.dart';
import 'product_plans.dart';

/// Brand palette. Repeated locally, as `hero.dart` does, so this card can be
/// used from `main.dart`, `screens.dart` or a test without an import cycle.
const Color _navy = Color(0xFF061121);
const Color _navyDeep = Color(0xFF0B1C32);
const Color _ivory = Color(0xFFFFF7EB);
const Color _gold = Color(0xFFEDBC57);
const Color _goldDeep = Color(0xFFB77A24);

/// Hairlines, muted copy and shadows as fixed ARGB values rather than an alpha
/// helper, so the card renders identically on every Flutter version this app
/// builds with.
const Color _lineDark = Color(0x59EDBC57);
const Color _lineLight = Color(0x66B77A24);
const Color _mutedDark = Color(0xFFC3CFDE);
const Color _mutedLight = Color(0xFF3D4A5C);
const Color _shadowDark = Color(0x73000000);
const Color _shadowLight = Color(0x1A061121);

/// Gold that reads against the current surface.
Color _goldOn(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? _gold : _goldDeep;

/// A product on the home page: artwork, name, one line of copy, availability,
/// and a working route to the product page.
class HomeProductCard extends StatelessWidget {
  const HomeProductCard({
    super.key,
    required this.slug,
    required this.name,
    required this.tagline,
    required this.stage,
    required this.onView,
    this.onInterest,
  });

  /// Catalogue slug. Also the artwork filename: `assets/cards/$slug.jpg`.
  final String slug;

  /// Product name as published. A brand identifier, so never translated.
  final String name;

  /// English tagline. Spanish copy wins when the locale has it.
  final String tagline;

  /// Catalogue stage: `planned` or `in_development`.
  final String stage;

  /// Opens the product page. Always available.
  final VoidCallback onView;

  /// Opens the enquiry form. Null while enquiries are closed, which hides the
  /// button rather than showing one that cannot work.
  final VoidCallback? onInterest;

  bool get _planned => stage == 'planned';

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final Color gold = _goldOn(context);
    final Color surface = dark ? _navyDeep : _ivory;
    final Color ink = dark ? _ivory : _navy;
    final Color muted = dark ? _mutedDark : _mutedLight;

    final String stageLabel = s.status(
      _planned ? 'planned' : 'inDevelopment',
      _planned ? 'Planned' : 'In development',
    );
    final String viewLabel = s.hasLandingPack
        ? "${s.action('readMore', 'View')} · $name"
        : s.isTranslated ? 'Ver $name' : 'View $name';
    final String interestLabel =
        s.action('registerInterest', 'Register interest');
    final String copy = s.local('card.$slug', s.product(slug)?.tagline ?? tagline);

    return Semantics(
      container: true,
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) {
          final bool compact = constraints.maxWidth < 340;
          final double pad = compact ? 14 : 18;

          return Container(
            decoration: BoxDecoration(
              color: surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: dark ? _lineDark : _lineLight),
              boxShadow: <BoxShadow>[
                BoxShadow(
                  color: dark ? _shadowDark : _shadowLight,
                  blurRadius: 26,
                  offset: const Offset(0, 12),
                ),
              ],
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                AspectRatio(
                  aspectRatio: 1376 / 768,
                  child: Image.asset(
                    'assets/cards/$slug.jpg',
                    fit: BoxFit.cover,
                    excludeFromSemantics: true,
                    errorBuilder: (BuildContext context, Object error,
                            StackTrace? stack) =>
                        _ArtworkFallback(gold: gold, dark: dark),
                  ),
                ),
                Padding(
                  padding: EdgeInsets.all(pad),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      _StageBadge(label: stageLabel, gold: gold),
                      const SizedBox(height: 10),
                      Text(
                        name,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: ink,
                          fontSize: compact ? 18 : 20,
                          fontWeight: FontWeight.w700,
                          height: 1.2,
                          letterSpacing: -0.2,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        copy,
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: muted,
                          fontSize: compact ? 13.5 : 14.5,
                          height: 1.45,
                        ),
                      ),
                      const SizedBox(height: 12),
                      PlanSummaryLine(slug: slug, interactive: true),
                      const SizedBox(height: 14),
                      Wrap(
                        spacing: 10,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: <Widget>[
                          TextButton(
                            key: ValueKey<String>('view-$slug'),
                            onPressed: onView,
                            style: TextButton.styleFrom(
                              backgroundColor: gold,
                              foregroundColor: _navy,
                              minimumSize: const Size(0, 48),
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 18, vertical: 12),
                              tapTargetSize: MaterialTapTargetSize.padded,
                              shape: const StadiumBorder(),
                              textStyle: TextStyle(fontFamilyFallback: const ['TrillionGlobal'],
                                fontSize: compact ? 14 : 15,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 0.1,
                              ),
                            ),
                            child: Text(viewLabel),
                          ),
                          if (onInterest != null)
                            OutlinedButton(
                              key: ValueKey<String>('interest-$slug'),
                              onPressed: onInterest,
                              style: OutlinedButton.styleFrom(
                                foregroundColor: ink,
                                minimumSize: const Size(0, 48),
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 16, vertical: 12),
                                tapTargetSize: MaterialTapTargetSize.padded,
                                side: BorderSide(color: gold, width: 1.2),
                                shape: const StadiumBorder(),
                                textStyle: TextStyle(fontFamilyFallback: const ['TrillionGlobal'],
                                  fontSize: compact ? 13.5 : 14.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              child: Text(interestLabel),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// The availability pill. Rendered exactly as the strings resolve it, so the
/// wording a test looks for is the wording a visitor reads.
class _StageBadge extends StatelessWidget {
  const _StageBadge({required this.label, required this.gold});

  final String label;
  final Color gold;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: gold, width: 1),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: gold,
          fontSize: 11,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.3,
        ),
      ),
    );
  }
}

/// Shown when a card image cannot be loaded. Neutral rather than a red error
/// box, and it carries no text, so it never implies anything about the product.
class _ArtworkFallback extends StatelessWidget {
  const _ArtworkFallback({required this.gold, required this.dark});

  final Color gold;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: dark
              ? const <Color>[Color(0xFF0B1C32), Color(0xFF061121)]
              : const <Color>[Color(0xFFFFF7EB), Color(0xFFEFE4D2)],
        ),
      ),
      child: Center(
        child: Icon(Icons.auto_awesome_outlined, color: gold, size: 26),
      ),
    );
  }
}
