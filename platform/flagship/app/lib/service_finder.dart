// A short, local service finder for the Solutions page.
//
// The audited page was static: every visitor was sent to Contact whether they
// needed a website, an app, automation or a security review. This widget asks
// one question, offers the eight services the site can actually commission as
// plain goal choices, and then hands the visitor a single button to the
// matching `/services/<slug>` page.
//
// Nothing is captured, stored, sent or booked here. The only output is a
// navigation callback the shell already owns, so the finder cannot create a
// lead, a contact record or a false availability claim.

import 'package:flutter/material.dart';

import 'content.dart';
import 'i18n/locale_scope.dart';
import 'screens.dart';

/// Goal wording for each service, keyed by slug.
///
/// A slug with no entry falls back to the service name, so a service added to
/// `content.dart` still appears rather than silently vanishing from the finder.
const Map<String, String> _goalLabels = <String, String>{
  'website-development': 'A new website',
  'website-redesign': 'A website that needs rebuilding',
  'mobile-apps': 'An app for phones',
  'custom-software': 'Custom software for my business',
  'game-development': 'A game or interactive experience',
  'business-automation': 'Automate repetitive work',
  'marketing': 'More customers finding you',
  'security-review': 'A security and infrastructure review',
};

/// The few strings this widget adds that `es_strings.dart` does not carry yet.
///
/// Kept local so the finder can speak Spanish today without creating a second
/// source of truth for the rest of the site. Move them into `es_strings.dart`
/// the next time that file is touched.
String _t(bool translated, String english, String spanish) =>
    translated ? spanish : english;

/// Asks what the visitor needs, then points at one service page.
class ServiceFinder extends StatefulWidget {
  const ServiceFinder({super.key, required this.go});

  /// Opens an in-app path, for example `/services/website-development`.
  final ValueChanged<String> go;

  @override
  State<ServiceFinder> createState() => _ServiceFinderState();
}

class _ServiceFinderState extends State<ServiceFinder> {
  String? _slug;

  void _choose(String slug) {
    if (slug == _slug) return;
    setState(() => _slug = slug);
  }

  void _reset() {
    if (_slug == null) return;
    setState(() => _slug = null);
  }

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final bool translated = s.isTranslated;
    final Service? chosen = _slug == null ? null : serviceBySlug(_slug!);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        SectionHeading(_t(translated, 'What do you need?', '¿Qué necesita?')),
        BodyText(
          _t(
            translated,
            'Pick the closest match. Nothing is sent, booked or charged here.',
            'Elija lo que más se acerque. Aquí no se envía, reserva ni cobra nada.',
          ),
        ),
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final double available =
                constraints.maxWidth.isFinite ? constraints.maxWidth : 640;
            final double widest =
                available >= 640 ? (available - 8) / 2 : available;
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: <Widget>[
                for (final Service service in services)
                  ConstrainedBox(
                    key: ValueKey('goal-${service.slug}'),
                    constraints: BoxConstraints(maxWidth: widest),
                    child: _GoalChoice(
                      label: s.service(service.slug)?.title ??
                          _goalLabels[service.slug] ??
                          service.name,
                      selected: service.slug == _slug,
                      onPressed: () => _choose(service.slug),
                    ),
                  ),
              ],
            );
          },
        ),
        if (chosen != null)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    s.service(chosen.slug)?.title ?? chosen.name,
                    style: Theme.of(context)
                        .textTheme
                        .titleLarge
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    s.service(chosen.slug)?.summary ?? chosen.summary,
                    style: Theme.of(context)
                        .textTheme
                        .bodyMedium
                        ?.copyWith(height: 1.5),
                  ),
                  const SizedBox(height: 14),
                  PrimaryButton(
                    label: _t(
                      translated,
                      'Open this service',
                      'Abrir este servicio',
                    ),
                    onPressed: () => widget.go(chosen.path),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: <Widget>[
            if (_slug != null)
              OutlineButton(
                label: s.action('reset', 'Reset'),
                onPressed: _reset,
              ),
            OutlineButton(
              label: s.enquiry('notSure', 'Not sure yet'),
              onPressed: () => widget.go('/contact'),
            ),
          ],
        ),
      ],
    );
  }
}

/// One goal choice. A plain button, so it works with a keyboard, a screen
/// reader and a thumb without a custom gesture.
class _GoalChoice extends StatelessWidget {
  const _GoalChoice({
    required this.label,
    required this.selected,
    required this.onPressed,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color gold = goldOn(context);
    // One node, not two. `TextButton` is already a semantics boundary, so a
    // bare `Semantics(selected: ...)` wrapper left the selected flag on an
    // ancestor while the label and the tap action stayed on the button: a
    // screen reader met a nameless "selected" node and a separate button.
    // Mirroring the header's `_NavButton`, the wrapper owns the whole node and
    // the button inside is excluded from the semantics tree. The TextButton
    // still takes keyboard focus and still answers Enter and Space.
    return Semantics(
      container: true,
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      onTap: onPressed,
      child: TextButton(
        onPressed: onPressed,
        style: TextButton.styleFrom(
          minimumSize: const Size(0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          alignment: Alignment.centerLeft,
          foregroundColor: selected ? gold : theme.colorScheme.onSurface,
          backgroundColor: theme.cardColor,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: BorderSide(
              color: selected ? gold : theme.dividerColor,
              width: selected ? 1.5 : 1,
            ),
          ),
        ),
        child: Text(
          label,
          textAlign: TextAlign.start,
          style: TextStyle(
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ),
    );
  }
}
