// The public contact address, with a one-tap copy.
//
// The audited Contact page showed the address as plain selectable text only, so
// a visitor on a phone had to long-press, drag the selection handles and hope.
// This keeps the address selectable — the fallback that always works — and adds
// a Copy email button that touches the clipboard only when it is pressed.
//
// Nothing is sent, stored or logged here: `Clipboard.setData` writes to the
// local clipboard, and the address is passed in by the caller, so this file
// holds no contact details of its own.

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'i18n/locale_scope.dart';

/// English and Spanish for the few strings this widget adds.
///
/// `esA11y` and `esActions` in `i18n/es_strings.dart` do not carry these keys
/// yet, so the pair lives here rather than in a second translation source.
/// Move them into those maps the next time that file is touched.
String _t(bool translated, String english, String spanish) =>
    translated ? spanish : english;

/// What the last copy attempt did. `idle` renders no feedback at all.
enum _CopyOutcome { idle, copied, failed }

/// The public contact address, with a Copy email button.
class ContactEmail extends StatefulWidget {
  const ContactEmail({super.key, required this.email});

  /// The address to show and copy, for example `hello@trillionaitech.com`.
  final String email;

  @override
  State<ContactEmail> createState() => _ContactEmailState();
}

class _ContactEmailState extends State<ContactEmail> {
  _CopyOutcome _outcome = _CopyOutcome.idle;

  @override
  void didUpdateWidget(ContactEmail oldWidget) {
    super.didUpdateWidget(oldWidget);
    // A different address makes the previous feedback a lie.
    if (oldWidget.email != widget.email) _outcome = _CopyOutcome.idle;
  }

  Future<void> _copy() async {
    final String address = widget.email.trim();
    if (address.isEmpty) {
      setState(() => _outcome = _CopyOutcome.failed);
      return;
    }
    try {
      await Clipboard.setData(ClipboardData(text: address));
      // The await can outlive the widget: a dialog closed, a route replaced.
      if (!mounted || widget.email.trim() != address) return;
      setState(() => _outcome = _CopyOutcome.copied);
    } catch (_) {
      // A browser refuses clipboard writes without a user gesture, on an
      // insecure origin, or when the permission is denied. Say so plainly and
      // point at the selection that always works rather than pretending.
      if (!mounted || widget.email.trim() != address) return;
      setState(() => _outcome = _CopyOutcome.failed);
    }
  }

  String? _feedback(bool translated) {
    switch (_outcome) {
      case _CopyOutcome.idle:
        return null;
      case _CopyOutcome.copied:
        return _t(
          translated,
          'Copied ${widget.email.trim()} to the clipboard.',
          'Se copió ${widget.email.trim()} en el portapapeles.',
        );
      case _CopyOutcome.failed:
        return _t(
          translated,
          'Could not copy automatically. Select the address above and copy it by hand.',
          'No se pudo copiar automáticamente. Seleccione la dirección de arriba y cópiela a mano.',
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool translated = LocaleScope.stringsOf(context).isTranslated;
    final String? feedback = _feedback(translated);
    final bool copied = _outcome == _CopyOutcome.copied;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        // Wrap rather than Row: at 320px, or at 200% text, the button drops
        // below the address instead of overflowing the card.
        Wrap(
          spacing: 12,
          runSpacing: 12,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: <Widget>[
            SelectableText(
              widget.email,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w600,
                color: theme.colorScheme.onSurface,
              ),
            ),
            TextButton.icon(
              onPressed: _copy,
              icon: const Icon(Icons.copy, size: 18),
              label: Text(_t(translated, 'Copy email', 'Copiar correo')),
              style: TextButton.styleFrom(
                minimumSize: const Size(0, 48),
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 12,
                ),
                foregroundColor: theme.colorScheme.primary,
                backgroundColor: theme.cardColor,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(color: theme.dividerColor),
                ),
              ),
            ),
          ],
        ),
        if (feedback != null)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Semantics(
              // Announced when it appears, without moving focus away from the
              // button the visitor just pressed.
              liveRegion: true,
              container: true,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Icon(
                    copied ? Icons.check_circle_outline : Icons.info_outline,
                    size: 16,
                    color: copied
                        ? theme.colorScheme.primary
                        : theme.colorScheme.error,
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      feedback,
                      style: theme.textTheme.bodySmall?.copyWith(
                        height: 1.4,
                        color: copied
                            ? theme.colorScheme.primary
                            : theme.colorScheme.error,
                      ),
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
