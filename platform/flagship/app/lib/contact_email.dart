// Direct email stays under the visitor's control. Opening a draft, writing to
// the clipboard and manually selecting the address are separate actions.

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'content.dart' show PublicMailbox, publicEmail;
import 'i18n/locale_scope.dart';
import 'mail_link_stub.dart' if (dart.library.js_interop) 'mail_link_web.dart';

/// English and Spanish for the few strings this widget adds.
///
/// `esA11y` and `esActions` in `i18n/es_strings.dart` do not carry these keys
/// yet, so the pair lives here rather than in a second translation source.
/// Move them into those maps the next time that file is touched.
String _t(bool translated, String english, String spanish) =>
    translated ? spanish : english;

enum _Outcome { idle, requested, copied, failed }

/// Only loopback previews use the test form and calendar. Every hosted copy
/// uses the same recipient-only handoff, including the www domain.
bool emailOnlyFor(Uri origin) =>
    (origin.scheme == 'https' || origin.scheme == 'http') &&
    !const {'localhost', '127.0.0.1', '::1'}.contains(origin.host);

/// A local review step. The subject and optional brief stay on the screen.
/// Only an explicit visitor action opens the allowlisted recipient.
class PublicEnquiry extends StatelessWidget {
  const PublicEnquiry({super.key, this.topic, this.brief = ''});

  final String? topic;
  final String brief;

  @override
  Widget build(BuildContext context) {
    final strings = LocaleScope.stringsOf(context);
    final es = strings.isSpanish;
    return AlertDialog(
      scrollable: true,
      title: Text(_t(es, 'Email our team', 'Escriba a nuestro equipo')),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (topic != null) ...[
            Text(_t(es, 'Suggested subject', 'Asunto sugerido')),
            SelectableText(topic!, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 12),
          ],
          if (brief.trim().isNotEmpty) ...[
            Text(_t(es,
                'Your brief stays here. Select and copy only what you want to share.',
                'Su plan se queda aquí. Seleccione y copie solo lo que quiera compartir.')),
            const SizedBox(height: 8),
            SelectableText(brief, key: const ValueKey('email-brief')),
          ] else
            Text(_t(es,
                'Tell us what you want to achieve and what help you need.',
                'Cuéntenos qué quiere lograr y qué ayuda necesita.')),
          const SizedBox(height: 16),
          const ContactEmail(email: publicEmail),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(strings.action('close', 'Close')),
        ),
      ],
    );
  }
}

/// The public contact address, with a Copy email button.
class ContactEmail extends StatefulWidget {
  const ContactEmail({super.key, required this.email, this.openEmail = openEmailApp});

  /// The address to show and copy, for example `hello@trillionaitech.com`.
  final String email;
  final ValueChanged<PublicMailbox>? openEmail;

  @override
  State<ContactEmail> createState() => _ContactEmailState();
}

class _ContactEmailState extends State<ContactEmail> {
  int _revision = 0;
  _Outcome _outcome = _Outcome.idle;

  @override
  void didUpdateWidget(ContactEmail oldWidget) {
    super.didUpdateWidget(oldWidget);
    // A different address makes the previous feedback a lie.
    if (oldWidget.email != widget.email) {
      _revision++;
      _outcome = _Outcome.idle;
    }
  }

  void _open(PublicMailbox mailbox, ValueChanged<PublicMailbox> launch) {
    _revision++;
    try {
      launch(mailbox);
    } catch (_) {
      // A missing handler can also fail silently. Show the fallback either way.
    }
    if (mounted) setState(() => _outcome = _Outcome.requested);
  }

  Future<void> _copy() async {
    final revision = ++_revision;
    final String address = widget.email.trim();
    if (address.isEmpty) {
      setState(() => _outcome = _Outcome.failed);
      return;
    }
    try {
      await Clipboard.setData(ClipboardData(text: address));
      // The await can outlive the widget: a dialog closed, a route replaced.
      if (!mounted || revision != _revision) return;
      setState(() => _outcome = _Outcome.copied);
    } catch (_) {
      // A browser refuses clipboard writes without a user gesture, on an
      // insecure origin, or when the permission is denied. Say so plainly and
      // point at the selection that always works rather than pretending.
      if (!mounted || revision != _revision) return;
      setState(() => _outcome = _Outcome.failed);
    }
  }

  String? _feedback(bool translated, bool support) {
    switch (_outcome) {
      case _Outcome.idle:
        return null;
      case _Outcome.requested:
        return _t(translated,
            'If no draft opened, copy the address and paste it into a new email.',
            'Si no se abrió un borrador, copie la dirección y péguela en un correo nuevo.');
      case _Outcome.copied:
        if (support) {
          return _t(translated, 'Support email copied.', 'Correo de soporte copiado.');
        }
        return _t(
          translated,
          'Copied ${widget.email.trim()} to the clipboard.',
          'Se copió ${widget.email.trim()} en el portapapeles.',
        );
      case _Outcome.failed:
        if (support) {
          return _t(translated,
              'Select and copy the support address manually.',
              'Seleccione y copie la dirección de soporte manualmente.');
        }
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
    final bool translated = LocaleScope.stringsOf(context).isSpanish;
    final mailbox = PublicMailbox.forAddress(widget.email);
    final launch = widget.openEmail;
    final support = mailbox == PublicMailbox.purchases;
    final feedback = _feedback(translated, support);
    final copied = _outcome == _Outcome.copied;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (mailbox != null && launch != null) ...[
          Text(_t(translated,
              'Only the address is filled in. Write, review and send the message yourself.',
              'Solo se incluye la dirección. Escriba, revise y envíe el mensaje usted mismo.')),
          const SizedBox(height: 8),
        ],
        // Wrap rather than Row: at 320px, or at 200% text, the button drops
        // below the address instead of overflowing the card.
        Wrap(
          spacing: 12,
          runSpacing: 12,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: <Widget>[
            SelectableText(
              widget.email,
              key: support ? const ValueKey('purchase-support-email') : null,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w600,
                color: theme.colorScheme.onSurface,
              ),
            ),
            if (mailbox != null && launch != null)
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 48)),
                onPressed: () => _open(mailbox, launch),
                child: Text(support
                    ? _t(translated, 'Open email app for support', 'Abrir el correo para soporte')
                    : _t(translated, 'Open email app', 'Abrir la aplicación de correo')),
              ),
            TextButton.icon(
              onPressed: _copy,
              icon: const Icon(Icons.copy, size: 18),
              label: Text(support
                  ? _t(translated, 'Copy support email', 'Copiar correo de soporte')
                  : _t(translated, 'Copy email', 'Copiar correo')),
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
                    color: _outcome == _Outcome.failed
                        ? theme.colorScheme.error
                        : theme.colorScheme.primary,
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      feedback,
                      style: theme.textTheme.bodySmall?.copyWith(
                        height: 1.4,
                        color: _outcome == _Outcome.failed
                            ? theme.colorScheme.error
                            : theme.colorScheme.primary,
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
