import 'package:flutter/material.dart';

import 'content.dart';
import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';
import 'screens.dart'
    show
        BodyText,
        BulletList,
        Eyebrow,
        OutlineButton,
        PageBody,
        Panel,
        PrimaryButton,
        SectionHeading,
        StageBadge;

import 'topic_content.dart';
export 'topic_content.dart';

/// The router handles normalisation and owns the missing-page fallback.
Widget? topicPage(String path, ValueChanged<String> go) =>
    topicTitles.containsKey(path) ? _TopicPage(path: path, go: go) : null;

class _TopicPage extends StatelessWidget {
  const _TopicPage({required this.path, required this.go});

  final String path;
  final ValueChanged<String> go;

  @override
  Widget build(BuildContext context) {
    final s = LocaleScope.stringsOf(context);
    final es = s.isSpanish;
    return PageBody(
      maxWidth: 840,
      children: [
        Eyebrow(path == '/roadmap'
            ? s.nav('products', 'Products')
            : s.nav('services', 'Services')),
        const SizedBox(height: 10),
        Semantics(
          container: true,
          header: true,
          child: Text(
            (es ? topicTitlesEs : topicTitles)[path]!,
            style: Theme.of(context)
                .textTheme
                .displaySmall
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
        ),
        const SizedBox(height: 14),
        BodyText((es ? topicIntrosEs : topicIntros)[path]!),
        ...switch (path) {
          '/ai-and-automation' => [
              SectionHeading(es ? 'De la consulta al borrador' : 'From enquiry to draft'),
              BodyText(es
                  ? 'Imagine que un taller recibe una solicitud de presupuesto. La IA podría proponer una categoría y preparar un borrador. Si faltan medidas, el equipo podría pedirlas antes de calcular el precio.'
                  : 'Imagine a workshop receives a request for a quote. AI could suggest a job category and draft a reply. If dimensions are missing, the team could ask for them before pricing the job.'),
              BodyText(es
                  ? 'Una persona revisaría la solicitud original, comprobaría el precio y decidiría qué enviar. Los casos dudosos quedarían pendientes de revisión.'
                  : 'A person would check the original request, confirm the price and decide what to send. Unclear requests would stay in a queue for review.'),
              ..._serviceLinks(s, 'business-automation', '/solutions',
                  es ? 'Ver un ejemplo de flujo de trabajo' : 'See an example workflow'),
            ],
          '/custom-development' => [
              SectionHeading(es ? 'Qué incluir en su propuesta' : 'What to put in a project brief'),
              BodyText(es
                  ? 'Por ejemplo, un instalador podría necesitar un registro de visitas que funcione sin cobertura y se sincronice al volver al taller.'
                  : 'For example, an installer might need a job log that works without mobile coverage and syncs back at the workshop.'),
              BulletList(es
                  ? const [
                      '¿Quién registra cada visita y quién puede corregirla?',
                      '¿Qué datos deben pasar al sistema que ya utiliza?',
                      '¿Cómo comprobará el equipo que cada visita se guardó una sola vez?',
                    ]
                  : const [
                      'Who records each visit and who can correct it?',
                      'Which details need to reach your existing system?',
                      'How will the team check that each visit was saved exactly once?',
                    ]),
              ..._serviceLinks(s, 'custom-software', '/portfolio',
                  es ? 'Ver conceptos de diseño' : 'View design concepts'),
            ],
          '/security-and-trust' => [
              SectionHeading(es ? 'Antes de la revisión' : 'Before the review'),
              BodyText(es
                  ? 'Acuerde qué sistemas, datos y permisos se revisarán. Las pruebas en sistemas en producción requieren autorización expresa. La revisión ayuda a priorizar las correcciones y no otorga una certificación.'
                  : 'Agree which systems, data and access permissions are in scope. Testing live systems requires explicit permission. The review helps prioritise fixes and does not confer certification.'),
              SectionHeading(es ? 'Consultas de prueba' : 'Preview enquiries'),
              BodyText(es
                  ? 'Use solo datos ficticios en el formulario de prueba. La vista previa no envía consultas reales al equipo. Deje fuera las contraseñas y los datos de clientes.'
                  : 'Use fictional details only in the test form. The preview does not deliver real enquiries to the team. Leave out passwords and customer records.'),
              ..._serviceLinks(s, 'security-review', '/privacy',
                  es ? 'Leer el borrador de privacidad' : 'Read the draft privacy notice'),
            ],
          '/roadmap' => _roadmap(s),
          _ => throw StateError('Missing topic content for $path'),
        },
      ],
    );
  }

  List<Widget> _serviceLinks(
    SiteStrings s,
    String slug,
    String relatedPath,
    String relatedLabel,
  ) {
    final service = serviceBySlug(slug)!;
    final copy = s.service(slug);
    return [
      SectionHeading(s.heading('includes', 'What a typical project includes')),
      BulletList(copy?.includes ?? service.includes),
      const SizedBox(height: 16),
      Wrap(
        spacing: 12,
        runSpacing: 12,
        children: [
          PrimaryButton(
            label: copy?.title ?? service.name,
            onPressed: () => go(service.path),
          ),
          OutlineButton(label: relatedLabel, onPressed: () => go(relatedPath)),
        ],
      ),
    ];
  }

  List<Widget> _roadmap(SiteStrings s) {
    final groups = <String, List<Product>>{};
    for (final product in products) {
      (groups[product.stage] ??= <Product>[]).add(product);
    }
    return [
      for (final group in groups.values) ...[
        const SizedBox(height: 16),
        _stagePanel(s, group),
      ],
      const SizedBox(height: 20),
      PrimaryButton(
        label: s.action('allProducts', 'All products'),
        onPressed: () => go('/products'),
      ),
    ];
  }

  Widget _stagePanel(SiteStrings s, List<Product> group) {
    final first = group.first;
    final key = first.stage == 'in_development' ? 'inDevelopment' : first.stage;
    final label = s.status(key, first.stageLabel);
    return Panel(
      key: ValueKey('roadmap-${first.stage}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            container: true,
            header: true,
            child: StageBadge('$label (${group.length})'),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final product in group)
                OutlineButton(
                  label: product.name,
                  onPressed: () => go(product.path),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
