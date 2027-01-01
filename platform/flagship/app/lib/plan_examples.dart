import 'package:flutter/material.dart';

import 'content.dart';
import 'i18n/locale_scope.dart';
import 'screens.dart' show BodyText, OutlineButton, Panel, PrimaryButton, goldOn;

/// A fixed set of examples. Only the selected example changes, and choosing
/// one never submits a brief or opens an enquiry.
typedef _Story = ({
  String label,
  String brief,
  List<String> steps,
  String outcome,
});

typedef _Example = ({String service, _Story en, _Story es});

const _examples = <_Example>[
  (
    service: 'website-development',
    en: (
      label: 'Bakery',
      brief: 'I need to know how much bread to bake before I start at 4 am.',
      steps: [
        'List tomorrow’s loaves and the number available for pickup.',
        'Let customers reserve a quantity and choose a pickup time.',
        'Close orders at 6 pm and total the loaves by variety.',
      ],
      outcome: 'The baker starts with a bake list and a pickup schedule.',
    ),
    es: (
      label: 'Panadería',
      brief: 'Necesito saber cuánto pan hornear antes de empezar a las cuatro de la mañana.',
      steps: [
        'Publicar los tipos de pan y las cantidades disponibles para mañana.',
        'Dejar que cada cliente reserve una cantidad y elija cuándo recogerla.',
        'Cerrar los pedidos a las seis de la tarde y sumar las piezas de cada tipo.',
      ],
      outcome: 'El panadero empieza con una lista de producción y un horario de recogida.',
    ),
  ),
  (
    service: 'business-automation',
    en: (
      label: 'Joinery workshop',
      brief: 'We copy every accepted quote into a job sheet by hand.',
      steps: [
        'Start a draft job sheet when the customer accepts a quote.',
        'Copy the dimensions, timber and fittings from that quote.',
        'Ask the workshop lead to check the details before cutting starts.',
      ],
      outcome: 'The team works from one approved job sheet linked to the quote.',
    ),
    es: (
      label: 'Carpintería',
      brief: 'Pasamos a mano cada presupuesto aceptado a una orden de trabajo.',
      steps: [
        'Crear un borrador cuando el cliente acepte el presupuesto.',
        'Copiar las medidas, la madera y los herrajes del presupuesto.',
        'Pedir al responsable del taller que revise la orden antes de cortar.',
      ],
      outcome: 'El equipo utiliza una sola orden aprobada y vinculada al presupuesto.',
    ),
  ),
  (
    service: 'mobile-apps',
    en: (
      label: 'Mobile mechanic',
      brief: 'I lose track of parts when I fix machinery on farms without reception.',
      steps: [
        'Download the day’s jobs before leaving the workshop.',
        'Record parts and hours on the phone, even offline.',
        'Sync each service record when coverage returns and flag missing parts.',
      ],
      outcome: 'The mechanic can see which machines need a return visit and what to bring.',
    ),
    es: (
      label: 'Mecánica a domicilio',
      brief: 'Pierdo la cuenta de las piezas cuando reparo maquinaria en fincas sin cobertura.',
      steps: [
        'Descargar las órdenes del día antes de salir del taller.',
        'Anotar las piezas y las horas en el móvil, incluso sin conexión.',
        'Sincronizar los registros al recuperar la señal y marcar las piezas que faltan.',
      ],
      outcome: 'El mecánico sabe qué máquinas necesitan otra visita y qué piezas llevar.',
    ),
  ),
];

class PlanExamples extends StatefulWidget {
  const PlanExamples({super.key, required this.go});

  final ValueChanged<String> go;

  @override
  State<PlanExamples> createState() => _PlanExamplesState();
}

class _PlanExamplesState extends State<PlanExamples> {
  _Example? _selected;

  @override
  Widget build(BuildContext context) {
    final strings = LocaleScope.stringsOf(context);
    final es = strings.isTranslated;
    final theme = Theme.of(context);
    final selected = _selected;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(
          header: true,
          child: Text(
            es ? 'De una idea inicial a un plan de trabajo' : 'From a rough idea to a working plan',
            style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
          ),
        ),
        const SizedBox(height: 10),
        BodyText(es
            ? 'Elija un negocio ficticio para ver cómo podría resolver un problema cotidiano.'
            : 'Choose a fictional business to see how it could solve an everyday problem.'),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (final example in _examples)
              _choice(example, es ? example.es.label : example.en.label),
          ],
        ),
        if (selected != null) ...[
          const SizedBox(height: 16),
          _plan(context, selected.service, es ? selected.es : selected.en),
        ],
      ],
    );
  }

  Widget _choice(_Example example, String label) {
    final selected = _selected == example;
    void choose() => setState(() => _selected = example);
    return Semantics(
      key: ValueKey('plan-${example.service}'),
      container: true,
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      onTap: choose,
      child: OutlinedButton(
        onPressed: choose,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          side: selected ? BorderSide(color: goldOn(context), width: 2) : null,
        ),
        child: Text(
          selected ? '✓ $label' : label,
          textAlign: TextAlign.center,
          style: TextStyle(fontWeight: selected ? FontWeight.bold : FontWeight.w500),
        ),
      ),
    );
  }

  Widget _plan(BuildContext context, String slug, _Story story) {
    final strings = LocaleScope.stringsOf(context);
    final es = strings.isTranslated;
    final service = serviceBySlug(slug)!;
    final name = strings.service(slug)?.title ?? service.name;
    final theme = Theme.of(context);
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            header: true,
            liveRegion: true,
            container: true,
            child: Text(
              es ? '«${story.brief}»' : '“${story.brief}”',
              style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
          const SizedBox(height: 16),
          for (final (index, step) in story.steps.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${index + 1}.', style: theme.textTheme.titleMedium?.copyWith(
                    color: goldOn(context),
                    fontWeight: FontWeight.bold,
                  )),
                  const SizedBox(width: 12),
                  Expanded(child: Text(step, style: theme.textTheme.bodyLarge)),
                ],
              ),
            ),
          const Divider(),
          const SizedBox(height: 8),
          BodyText(story.outcome),
          Wrap(
            spacing: 12,
            runSpacing: 10,
            children: [
              PrimaryButton(
                key: const ValueKey('plan-service'),
                label: es ? 'Ver servicio de ${name.toLowerCase()}' : 'Explore ${name.toLowerCase()}',
                onPressed: () => widget.go(service.path),
              ),
              OutlineButton(
                key: const ValueKey('plan-reset'),
                label: strings.action('reset', 'Reset'),
                onPressed: () => setState(() => _selected = null),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
