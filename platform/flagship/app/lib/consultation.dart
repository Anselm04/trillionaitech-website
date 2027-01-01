import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'consultation_steps.dart';
import 'content.dart';
import 'i18n/locale_scope.dart';

typedef ReviewBrief = Future<void> Function(
    String subject, String title, String draft);

/// A local worksheet. Opening the normal enquiry flow still requires its
/// availability check and separate consent before anything can be recorded.
class Consultation extends StatefulWidget {
  const Consultation({super.key, required this.review});

  final ReviewBrief review;

  @override
  State<Consultation> createState() => _ConsultationState();
}

class _ConsultationState extends State<Consultation> {
  final _goal = TextEditingController();
  Service? _service;
  String? _stage;
  bool _started = false;
  bool _preview = false;
  bool _tooLong = false;
  int _revision = 0;
  String? _copied;
  bool _copyFailed = false;

  @override
  void dispose() {
    _goal.dispose();
    super.dispose();
  }

  void _edit({bool reset = false}) {
    setState(() {
      _revision++;
      _copied = null;
      _copyFailed = false;
      _preview = false;
      if (reset) {
        _started = false;
        _stage = null;
        _service = null;
        _goal.clear();
        _tooLong = false;
      }
    });
  }

  Future<void> _copy(String brief) async {
    final revision = ++_revision;
    bool success = false;
    try {
      await Clipboard.setData(ClipboardData(text: brief));
      success = true;
    } catch (_) {
      // The selectable draft remains usable with clipboard access denied.
    }
    if (!mounted || revision != _revision) return;
    setState(() {
      _copied = brief;
      _copyFailed = !success;
    });
  }

  Widget _option(String id, String label, bool selected, VoidCallback choose) =>
      Semantics(
        selected: selected,
        child: OutlinedButton(
          key: ValueKey('consult-$id'),
          onPressed: choose,
          style: OutlinedButton.styleFrom(
            minimumSize: const Size(0, 48),
            backgroundColor:
                selected ? Theme.of(context).colorScheme.secondaryContainer : null,
            foregroundColor:
                selected ? Theme.of(context).colorScheme.onSecondaryContainer : null,
          ),
          child: Text(label),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final strings = LocaleScope.stringsOf(context);
    final es = strings.isSpanish;
    final theme = Theme.of(context).textTheme;
    final stages = {
      'idea': es ? 'Tengo una idea' : 'I have an idea',
      'existing': es ? 'Quiero mejorar lo que ya tengo' : 'I want to improve what I have',
      'launch': es ? 'Quiero preparar el lanzamiento' : 'I want to prepare for launch',
    };
    String title(Service service) => strings.service(service.slug)?.title ?? service.name;
    final service = _service;
    final stage = _stage;
    final reset = TextButton(
      key: const ValueKey('consult-reset'),
      onPressed: () => _edit(reset: true),
      child: Text(es ? 'Empezar de nuevo' : 'Start again'),
    );
    if (!_started) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(es
              ? 'Elija un servicio y una etapa para ver tres pasos sugeridos. El plan usa una guía escrita y no reserva citas.'
              : 'Choose a service and stage for three suggested steps. This guide uses written examples and does not book a consultation.'),
          const SizedBox(height: 12),
          OutlinedButton(
            key: const ValueKey('consult-start'),
            onPressed: () => setState(() => _started = true),
            child: Text(es ? 'Preparar un plan' : 'Plan my project'),
          ),
        ],
      );
    }

    if (_preview && service != null && stage != null) {
      final steps = consultationSteps(service.slug, stage, es);
      final draft = [
        title(service),
        stages[stage]!,
        if (_goal.text.trim().isNotEmpty)
          '${es ? "Mi objetivo" : "My goal"} — ${_goal.text.trim()}',
        '',
        es ? 'Próximos pasos propuestos' : 'Suggested next steps',
        for (var i = 0; i < steps.length; i++) '${i + 1}. ${steps[i]}',
      ].join('\n');
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            header: true,
            liveRegion: true,
            child: Text(es ? 'Su plan' : 'Your project brief', style: theme.titleLarge),
          ),
          const SizedBox(height: 12),
          SelectableText(draft, key: const ValueKey('consult-draft')),
          const SizedBox(height: 12),
          Text(es
              ? 'Para compartir el plan, cópielo y pegue solo lo que desee enviar en un correo a $publicEmail. El formulario es de prueba. Aún no se ha enviado nada.'
              : 'To share your brief, copy it and paste only what you want to send into an email to $publicEmail. The form is for testing. Nothing has been sent.'),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 8, children: [
            FilledButton(
              key: const ValueKey('consult-review'),
              onPressed: () => widget.review(service.enquirySubject, title(service), draft),
              child: Text(es ? 'Revisar la consulta' : 'Review enquiry'),
            ),
            OutlinedButton(
              key: const ValueKey('consult-copy'),
              onPressed: () => _copy(draft),
              child: Text(es ? 'Copiar el plan' : 'Copy brief'),
            ),
            TextButton(
              key: const ValueKey('consult-edit'),
              onPressed: _edit,
              child: Text(es ? 'Editar' : 'Edit brief'),
            ),
            reset,
          ]),
          if (_copied == draft)
            Semantics(
              liveRegion: true,
              child: Text(_copyFailed
                  ? (es ? 'Seleccione el texto para copiarlo.' : 'Select the text to copy it manually.')
                  : (es ? 'Plan copiado.' : 'Brief copied.')),
            ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(es ? '¿Qué necesita?' : 'What do you want to work on?', style: theme.titleLarge),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final item in services)
            _option(item.slug, title(item), item == service,
                () => setState(() => _service = item)),
        ]),
        const SizedBox(height: 20),
        Text(es ? '¿En qué etapa está?' : 'Where are you starting from?', style: theme.titleLarge),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final entry in stages.entries)
            _option(entry.key, entry.value, entry.key == stage,
                () => setState(() => _stage = entry.key)),
        ]),
        const SizedBox(height: 20),
        Text(es ? '¿Qué resultado busca? (Opcional)' : 'What would success look like? (Optional)',
            style: theme.titleMedium),
        Text(es
            ? 'El borrador se queda en esta página. No incluya datos personales ni confidenciales.'
            : 'The draft stays on this page. Leave out personal or confidential details.'),
        TextField(
          key: const ValueKey('consult-goal'),
          controller: _goal,
          onChanged: (value) {
            // Reserve space for translated steps. The API measures UTF-16,
            // while Flutter counts a whole emoji family as one character.
            final exceedsLimit = value.trim().length > 1000;
            if (_tooLong != exceedsLimit) setState(() => _tooLong = exceedsLimit);
          },
          minLines: 2,
          maxLines: 4,
          maxLength: 400,
          enableSuggestions: false,
          autocorrect: false,
          decoration: InputDecoration(labelText: es ? 'Mi objetivo' : 'My goal'),
        ),
        if (_tooLong)
          Semantics(
            liveRegion: true,
            child: Text(es
                ? 'Acorte el objetivo. Algunos símbolos ocupan más espacio.'
                : 'Shorten your goal. Some symbols take up extra space.'),
          ),
        Wrap(spacing: 8, runSpacing: 8, children: [
          FilledButton(
            key: const ValueKey('consult-preview'),
            onPressed: service == null || stage == null || _tooLong
                ? null : () => setState(() => _preview = true),
            child: Text(es ? 'Ver mi plan' : 'Preview my brief'),
          ),
          reset,
        ]),
      ],
    );
  }
}
