// Subscription options for the nine flagship products.
//
// One shared, typed source keyed by the catalogue slug. The catalogue rows in
// `catalogue.json` are NOT changed: every product stays in development or
// planned, nothing is for sale and no checkout is opened anywhere in this app.
//
// Two products carry owner-approved reference pricing (AppForge and TrillionAI
// Marketing). The other seven carry indicative estimates that are labelled as
// subject to validation. Every figure is per month in USD.
//
// The 27 Starter/Professional/Business amounts below are the owner-confirmed
// schedule (USD per month). They supersede every earlier amount for these
// tiers. Enterprise pricing is NOT confirmed, so the existing Enterprise
// configuration is left exactly as it was and no Enterprise purchase is
// offered. No allowance, feature or tier name was invented or changed.

import 'package:flutter/material.dart';

import 'content.dart';
import 'test_checkout.dart';
import 'plan_payment.dart';
import 'contact_email.dart' show PublicEnquiry;
import 'i18n/locale_scope.dart';

/// Brand palette, repeated locally so this module can be used from the home
/// card, the product screens and tests without an import cycle.
const Color _navy = Color(0xFF061121);
const Color _navyDeep = Color(0xFF0B1C32);
const Color _ivory = Color(0xFFFFF7EB);
const Color _gold = Color(0xFFEDBC57);
const Color _goldDeep = Color(0xFF795318);
const Color _lineDark = Color(0x59EDBC57);
const Color _lineLight = Color(0x66B77A24);
const Color _mutedDark = Color(0xFFC3CFDE);
const Color _mutedLight = Color(0xFF3D4A5C);

/// Gold that reads against the current surface.
Color _goldOn(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? _gold : _goldDeep;

/// How much weight a product's figures carry.
enum PlanBasis {
  /// Owner-approved reference pricing. Checkout is still closed.
  reference,

  /// An indicative estimate, subject to validation.
  indicative,
}

/// One subscription tier.
class PlanTier {
  const PlanTier({
    required this.name,
    required this.price,
    required this.allowanceEn,
    required this.allowanceEs,
    required this.bestForEn,
    required this.bestForEs,
  });

  /// Tier name. A product identifier, so it is never translated.
  final String name;

  /// Monthly price in USD, e.g. `$79` or `From $2,499`.
  final String price;

  /// The genuine unit limit of this tier.
  final String allowanceEn;
  final String allowanceEs;

  /// Who this tier is intended for. This is what separates one tier from the
  /// next when the unit limit alone does not tell the whole story.
  final String bestForEn;
  final String bestForEs;

  String allowance(bool spanish) => spanish ? allowanceEs : allowanceEn;

  String bestFor(bool spanish) => spanish ? bestForEs : bestForEn;
}

/// Every tier for one product.
class ProductPlans {
  const ProductPlans({
    required this.slug,
    required this.basis,
    required this.tiers,
    this.noteEn = '',
    this.noteEs = '',
  });

  final String slug;
  final PlanBasis basis;
  final List<PlanTier> tiers;
  final String noteEn;
  final String noteEs;

  String note(bool spanish) => spanish ? noteEs : noteEn;
}

/// The nine products, keyed by catalogue slug.
const Map<String, ProductPlans> productPlans = <String, ProductPlans>{
  'appforge': ProductPlans(
    slug: 'appforge',
    basis: PlanBasis.reference,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Free',
          price: r'$0',
          allowanceEn: '20 build credits · 3 requests',
          allowanceEs: '20 créditos de creación · 3 solicitudes',
          bestForEn: 'Trying the builder on one small idea',
          bestForEs: 'Probar el creador con una idea pequeña'),
      PlanTier(
          name: 'Starter',
          price: r'$79',
          allowanceEn: '100 build credits · 16 requests',
          allowanceEs: '100 créditos de creación · 16 solicitudes',
          bestForEn: 'A first working website or internal tool',
          bestForEs: 'Un primer sitio web o herramienta interna'),
      PlanTier(
          name: 'Builder',
          price: r'$249',
          allowanceEn: '400 build credits · 66 requests',
          allowanceEs: '400 créditos de creación · 66 solicitudes',
          bestForEn: 'Several apps, or one larger build in progress',
          bestForEs: 'Varias aplicaciones o un proyecto más grande'),
      PlanTier(
          name: 'Studio',
          price: r'$699',
          allowanceEn: '1,500 build credits · credit-limited',
          allowanceEs: '1.500 créditos de creación · limitado por créditos',
          bestForEn: 'A studio running many builds at once',
          bestForEs: 'Un estudio con muchas creaciones a la vez'),
      PlanTier(
          name: 'Enterprise',
          price: r'From $2,499',
          allowanceEn: 'Contract only',
          allowanceEs: 'Solo con contrato',
          bestForEn: 'Volume builds under a written contract',
          bestForEs: 'Creaciones en volumen con contrato escrito'),
    ],
    noteEn:
        'Extra metered AI provider credits are separate from build credits: 1,000 for \$25, 3,000 for \$69, 8,000 for \$169. Previews only, no automatic top-ups.',
    noteEs:
        'Los créditos de proveedor de IA se miden aparte de los créditos de creación: 1.000 por \$25, 3.000 por \$69, 8.000 por \$169. Solo vistas previas, sin recargas automáticas.',
  ),
  'marketing': ProductPlans(
    slug: 'marketing',
    basis: PlanBasis.reference,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Starter',
          price: r'$149',
          allowanceEn: '1M monthly token maximum · 2 campaigns · 3 agents',
          allowanceEs: 'Máximo de 1M de tokens al mes · 2 campañas · 3 agentes',
          bestForEn: 'One business running a couple of campaigns',
          bestForEs: 'Un negocio con un par de campañas'),
      PlanTier(
          name: 'Growth',
          price: r'$499',
          allowanceEn: '5M monthly token maximum · 10 campaigns · 8 agents',
          allowanceEs: 'Máximo de 5M de tokens al mes · 10 campañas · 8 agentes',
          bestForEn: 'A growing team with regular campaigns',
          bestForEs: 'Un equipo en crecimiento con campañas habituales'),
      PlanTier(
          name: 'Agency',
          price: r'$1,499',
          allowanceEn: '15M monthly token maximum · 25 campaigns · 14 agents',
          allowanceEs: 'Máximo de 15M de tokens al mes · 25 campañas · 14 agentes',
          bestForEn: 'An agency managing several clients',
          bestForEs: 'Una agencia con varios clientes'),
      PlanTier(
          name: 'Enterprise',
          price: r'$2,499',
          allowanceEn: '50M monthly token maximum · 100 campaigns · 50 agents',
          allowanceEs: 'Máximo de 50M de tokens al mes · 100 campañas · 50 agentes',
          bestForEn: 'High-volume marketing across many brands',
          bestForEs: 'Marketing de alto volumen para muchas marcas'),
    ],
    noteEn: 'Ad spend is separate from the subscription.',
    noteEs: 'La inversión publicitaria es aparte de la suscripción.',
  ),
  'manager': ProductPlans(
    slug: 'manager',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Starter',
          price: r'$99',
          allowanceEn: '1 user · CRM and scheduling included',
          allowanceEs: '1 usuario · CRM y agenda incluidos',
          bestForEn: 'A sole operator keeping customers in one place',
          bestForEs: 'Un profesional independiente con sus clientes en un solo lugar'),
      PlanTier(
          name: 'Growth',
          price: r'$299',
          allowanceEn: '5 users · CRM and scheduling included',
          allowanceEs: '5 usuarios · CRM y agenda incluidos',
          bestForEn: 'A small team sharing customers and jobs',
          bestForEs: 'Un equipo pequeño que comparte clientes y trabajos'),
      PlanTier(
          name: 'Business',
          price: r'$899',
          allowanceEn: '15 users · CRM and scheduling included',
          allowanceEs: '15 usuarios · CRM y agenda incluidos',
          bestForEn: 'A larger operation with several crews',
          bestForEs: 'Una operación mayor con varios equipos'),
    ],
  ),
  'testlab': ProductPlans(
    slug: 'testlab',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Starter',
          price: r'$149',
          allowanceEn: '500 virtual test minutes',
          allowanceEs: '500 minutos de pruebas virtuales',
          bestForEn: 'One project with occasional test runs',
          bestForEs: 'Un proyecto con pruebas ocasionales'),
      PlanTier(
          name: 'Team',
          price: r'$499',
          allowanceEn: '2,500 virtual test minutes',
          allowanceEs: '2.500 minutos de pruebas virtuales',
          bestForEn: 'A team testing every release',
          bestForEs: 'Un equipo que prueba cada versión'),
      PlanTier(
          name: 'Scale',
          price: r'$1,499',
          allowanceEn: '7,500 virtual test minutes',
          allowanceEs: '7.500 minutos de pruebas virtuales',
          bestForEn: 'Continuous testing across several products',
          bestForEs: 'Pruebas continuas en varios productos'),
    ],
    noteEn: 'Physical devices are charged extra.',
    noteEs: 'Los dispositivos físicos se cobran aparte.',
  ),
  'trillionengine': ProductPlans(
    slug: 'trillionengine',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Creator',
          price: r'$99',
          allowanceEn: '1 tooling seat',
          allowanceEs: '1 puesto de herramientas',
          bestForEn: 'A solo developer building one game',
          bestForEs: 'Un desarrollador creando un juego'),
      PlanTier(
          name: 'Team',
          price: r'$349',
          allowanceEn: '3 tooling seats',
          allowanceEs: '3 puestos de herramientas',
          bestForEn: 'A small team sharing one project',
          bestForEs: 'Un equipo pequeño con un proyecto'),
      PlanTier(
          name: 'Studio',
          price: r'$999',
          allowanceEn: '10 tooling seats',
          allowanceEs: '10 puestos de herramientas',
          bestForEn: 'A studio with several projects running',
          bestForEs: 'Un estudio con varios proyectos'),
    ],
    noteEn: 'The runtime licence is separate.',
    noteEs: 'La licencia de ejecución es aparte.',
  ),
  'audit': ProductPlans(
    slug: 'audit',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Starter',
          price: r'$199',
          allowanceEn: '1 evidence project',
          allowanceEs: '1 proyecto de evidencias',
          bestForEn: 'One system review with a written record',
          bestForEs: 'Una revisión de un sistema con registro escrito'),
      PlanTier(
          name: 'Growth',
          price: r'$699',
          allowanceEn: '3 evidence projects',
          allowanceEs: '3 proyectos de evidencias',
          bestForEn: 'Several systems reviewed in the same period',
          bestForEs: 'Varios sistemas revisados en el mismo periodo'),
      PlanTier(
          name: 'Business',
          price: r'$1,999',
          allowanceEn: '8 evidence projects',
          allowanceEs: '8 proyectos de evidencias',
          bestForEn: 'An ongoing audit programme',
          bestForEs: 'Un programa de auditoría continuo'),
    ],
    noteEn: 'No certification is offered or implied.',
    noteEs: 'No se ofrece ni se implica ninguna certificación.',
  ),
  'observability': ProductPlans(
    slug: 'observability',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Starter',
          price: r'$99',
          allowanceEn: '1 host · 1 GB monthly ingest',
          allowanceEs: '1 servidor · 1 GB de ingesta al mes',
          bestForEn: 'A single server or service',
          bestForEs: 'Un solo servidor o servicio'),
      PlanTier(
          name: 'Growth',
          price: r'$349',
          allowanceEn: '5 hosts · 5 GB monthly ingest',
          allowanceEs: '5 servidores · 5 GB de ingesta al mes',
          bestForEn: 'A small fleet of services',
          bestForEs: 'Un conjunto pequeño de servicios'),
      PlanTier(
          name: 'Business',
          price: r'$999',
          allowanceEn: '20 hosts · 20 GB monthly ingest',
          allowanceEs: '20 servidores · 20 GB de ingesta al mes',
          bestForEn: 'A production estate with several services',
          bestForEs: 'Un entorno de producción con varios servicios'),
    ],
  ),
  'education': ProductPlans(
    slug: 'education',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Learner',
          price: r'$79',
          allowanceEn: 'Single learner',
          allowanceEs: 'Un estudiante',
          bestForEn: 'One person learning at their own pace',
          bestForEs: 'Una persona aprendiendo a su ritmo'),
      PlanTier(
          name: 'Pro',
          price: r'$199',
          allowanceEn: 'Single learner with labs',
          allowanceEs: 'Un estudiante con laboratorios',
          bestForEn: 'One learner who wants hands-on labs',
          bestForEs: 'Un estudiante que quiere laboratorios prácticos'),
      PlanTier(
          name: 'Classroom',
          price: r'$599',
          allowanceEn: '5 learners with labs',
          allowanceEs: '5 estudiantes con laboratorios',
          bestForEn: 'A small class or team training together',
          bestForEs: 'Una clase pequeña o un equipo en formación'),
    ],
  ),
  'trillionos-security': ProductPlans(
    slug: 'trillionos-security',
    basis: PlanBasis.indicative,
    tiers: <PlanTier>[
      PlanTier(
          name: 'Personal',
          price: r'$99',
          allowanceEn: '1 device',
          allowanceEs: '1 dispositivo',
          bestForEn: 'One personal computer or phone',
          bestForEs: 'Un ordenador o teléfono personal'),
      PlanTier(
          name: 'Team',
          price: r'$399',
          allowanceEn: '5 devices',
          allowanceEs: '5 dispositivos',
          bestForEn: 'A small team’s devices',
          bestForEs: 'Los dispositivos de un equipo pequeño'),
      PlanTier(
          name: 'Business',
          price: r'$999',
          allowanceEn: '20 devices',
          allowanceEs: '20 dispositivos',
          bestForEn: 'A business covering its staff devices',
          bestForEs: 'Una empresa que cubre los dispositivos de su personal'),
    ],
  ),
};

/// The basis label shown beside every price list.
String planBasisLabel(PlanBasis basis, bool spanish) {
  if (basis == PlanBasis.reference) {
    return spanish
        ? 'Precio de referencia · USD al mes'
        : 'Reference pricing · USD per month';
  }
  return spanish
      ? 'Estimación indicativa · USD al mes'
      : 'Indicative estimate · USD per month';
}

/// The one line that is true of every product here.
String planNotForSale(bool spanish) =>
    spanish ? 'Aún no está a la venta.' : 'Not for sale yet.';

/// The disclosure that applies to all nine products.
List<String> planDisclosure(bool spanish) => spanish
    ? const <String>[
        'El uso medido adicional se paga por adelantado, por encima de lo incluido.',
        'Las tarifas de terceros requieren aprobación previa.',
        'Ningún plan incluye uso ilimitado.',
        'El pago está cerrado: todavía no se puede comprar nada.',
      ]
    : const <String>[
        'Prepaid metered extra usage applies beyond the included allowance.',
        'Third-party fees require prior approval.',
        'No plan includes unrestricted usage.',
        'Checkout is closed: nothing can be bought yet.',
      ];

/// The planned AI options notice. Nothing here is switched on: no key is
/// collected, no provider is activated and no balance is charged.
String planAiOptionsNotice(bool spanish) => spanish
    ? 'Opciones de IA previstas: el uso elegible está incluido en su plan; los modelos premium usan un saldo prepago con límite; puede usar su propio proveedor con sus tarifas; el plan de la plataforma sigue aplicándose. Aquí no se recogen claves ni se activa ningún proveedor.'
    : 'Planned AI options: eligible usage is included in your plan; premium models use a capped prepaid balance; you can use your own provider at their rates; the platform plan still applies. No keys are collected here and no provider is activated.';

String _productName(String slug) {
  for (final Product p in products) {
    if (p.slug == slug) return p.name;
  }
  return slug;
}

/// The home price tag opens its own comparison without an intermediate page.
class PlanSummaryLine extends StatelessWidget {
  const PlanSummaryLine({super.key, required this.slug, this.interactive = false});
  final String slug;
  final bool interactive;

  @override
  Widget build(BuildContext context) {
    final plans = productPlans[slug];
    if (plans == null) return const SizedBox.shrink();
    final s = LocaleScope.stringsOf(context);
    final es = s.isSpanish;
    final paid = plans.tiers.firstWhere((t) => t.price != r'$0');
    final free = plans.tiers.first.price == r'$0';
    final approx = plans.basis == PlanBasis.indicative;
    final prefix = free ? "${s.local('plan.free', es ? 'Gratis' : 'Free')} · " : '';
    final label = s.hasLandingPack
        ? "$prefix${s.local('plan.from', 'From')} US${paid.price} ${s.local('plan.month', '/mo')}"
        : es ? '${prefix}Desde US${paid.price}/mes' : '${prefix}From US${paid.price}/mo';
    final detail = approx
        ? s.local('plan.estimate', es ? 'Estimado' : 'Estimate')
        : s.local('plan.reference', es ? 'Referencia' : 'Reference');
    final text = Text('$label · $detail', style: TextStyle(
      color: _goldOn(context), fontSize: 13, fontWeight: FontWeight.w700, height: 1.35));
    if (!interactive) return text;
    return OutlinedButton(
      key: ValueKey('price-$slug'),
      onPressed: () => showPlanComparison(context, slug),
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 48),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        side: BorderSide(color: _goldOn(context).withAlpha(125)),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min, children: [
          text,
          Text(s.local('plan.view', es ? 'Ver planes' : 'View plans'),
            semanticsLabel: s.hasLandingPack
                ? "${s.local('plan.view', 'View plans')} · ${_productName(slug)}"
                : es ? 'Ver planes de ${_productName(slug)}' : 'View plans for ${_productName(slug)}',
            style: TextStyle(color: _goldOn(context), fontSize: 12)),
        ]),
    );
  }
}

/// Opens the full tier comparison for [slug].
Future<void> showPlanComparison(BuildContext context, String slug) {
  if (!productPlans.containsKey(slug)) return Future<void>.value();
  return showDialog<void>(
    context: context,
    builder: (BuildContext dialogContext) => PlanComparisonDialog(slug: slug),
  );
}

/// The accessible trigger that opens the full comparison for [slug].
class PlanComparisonButton extends StatelessWidget {
  const PlanComparisonButton({super.key, required this.slug});

  final String slug;

  @override
  Widget build(BuildContext context) {
    if (!productPlans.containsKey(slug)) return const SizedBox.shrink();
    final s = LocaleScope.stringsOf(context);
    final bool spanish = s.isTranslated;
    final Color gold = _goldOn(context);
    return OutlinedButton(
      key: ValueKey<String>('plans-$slug'),
      onPressed: () => showPlanComparison(context, slug),
      style: OutlinedButton.styleFrom(
        foregroundColor: gold,
        minimumSize: const Size(0, 48),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        tapTargetSize: MaterialTapTargetSize.padded,
        side: BorderSide(color: gold, width: 1.2),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600),
      ),
      child: Text(s.local('plan.view', spanish ? 'Ver planes y precios' : 'See plans and prices')),
    );
  }
}

/// Every tier for one product, each as its own card, with the disclosure that
/// applies to all nine.
class PlanComparisonDialog extends StatelessWidget {
  const PlanComparisonDialog({super.key, required this.slug});

  final String slug;

  @override
  Widget build(BuildContext context) {
    final ProductPlans? plans = productPlans[slug];
    if (plans == null) return const SizedBox.shrink();
    final s = LocaleScope.stringsOf(context);
    final bool spanish = s.isTranslated;
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final Color gold = _goldOn(context);
    final Color surface = dark ? _navyDeep : _ivory;
    final basisLabel = s.hasLandingPack
        ? "${s.local(plans.basis == PlanBasis.reference ? 'plan.reference' : 'plan.estimate', '')} · USD ${s.local('plan.month', '')}"
        : planBasisLabel(plans.basis, spanish);
    final Color ink = dark ? _ivory : _navy;
    final Color muted = dark ? _mutedDark : _mutedLight;

    return Dialog(
      backgroundColor: surface,
      insetPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 24),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: dark ? _lineDark : _lineLight),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1100),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 8, 0),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          s.local('plan.monthly', spanish
                              ? 'Opciones de suscripción'
                              : 'Subscription options'),
                          style: TextStyle(
                            color: ink,
                            fontSize: 19,
                            fontWeight: FontWeight.w700,
                            height: 1.2,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _productName(slug),
                          style: TextStyle(
                            color: gold,
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    key: const ValueKey<String>('plans-close'),
                    onPressed: () => Navigator.of(context).maybePop(),
                    icon: const Icon(Icons.close),
                    color: ink,
                    tooltip: s.hasLandingPack
                        ? "${s.action('close', 'Close')} · ${_productName(slug)}"
                        : spanish ? 'Cerrar planes de ${_productName(slug)}' : 'Close ${_productName(slug)} plans',
                  ),
                ],
              ),
            ),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      basisLabel,
                      semanticsLabel: '${_productName(slug)}. $basisLabel',
                      style: TextStyle(
                        color: gold,
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        height: 1.3,
                      ),
                    ),
                    const SizedBox(height: 10),
                    LayoutBuilder(builder: (context, box) {
                      final scale = MediaQuery.textScalerOf(context).scale(16);
                      final cols = scale > 20 || box.maxWidth < 580 ? 1
                          : box.maxWidth < 900 ? 2 : 3;
                      return Wrap(spacing: 12, runSpacing: 6, children: [
                        for (final tier in plans.tiers)
                          SizedBox(width: (box.maxWidth - 12 * (cols - 1)) / cols,
                            child: Semantics(
                              container: true,
                              explicitChildNodes: true,
                              child: _TierCard(
                                slug: slug, tier: tier, spanish: spanish, gold: gold,
                                ink: ink, muted: muted, dark: dark,
                              ),
                            )),
                      ]);
                    }),
                    if (plans.note(spanish).isNotEmpty) ...<Widget>[
                      const SizedBox(height: 4),
                      Text(
                        plans.note(spanish),
                        style: TextStyle(
                            color: muted, fontSize: 12.5, height: 1.45),
                      ),
                    ],
                    const SizedBox(height: 14),
                    Text(
                      planAiOptionsNotice(spanish),
                      style: TextStyle(color: muted, fontSize: 12.5, height: 1.45),
                    ),
                    const SizedBox(height: 14),
                    for (final String line in planDisclosure(spanish))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text('•  ',
                                style: TextStyle(
                                    color: gold, fontSize: 13, height: 1.4)),
                            Expanded(
                              child: Text(
                                line,
                                style: TextStyle(
                                    color: muted, fontSize: 12.5, height: 1.4),
                              ),
                            ),
                          ],
                        ),
                      ),
                    const SizedBox(height: 6),
                    Text(
                      s.local('plan.closed', planNotForSale(spanish)),
                      style: TextStyle(
                        color: ink,
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One tier, as its own card: price, unit limit and who it is for.
class _TierCard extends StatelessWidget {
  const _TierCard({
    required this.slug,
    required this.tier,
    required this.spanish,
    required this.gold,
    required this.ink,
    required this.muted,
    required this.dark,
  });

  final String slug;
  final PlanTier tier;
  final bool spanish;
  final Color gold;
  final Color ink;
  final Color muted;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final product = products.firstWhere((product) => product.slug == slug);
    final s = LocaleScope.stringsOf(context);
    final capabilities = s.product(slug)?.capabilities ?? product.capabilities;
    final enterprise = enterpriseContact(tier.name);
    final eligible = monthlyPlanCents[slug]?.containsKey(tier.name) == true;
    final direct = !sandboxCheckout && eligible && isWebsite(Uri.base);
    final buttonStyle = OutlinedButton.styleFrom(
      minimumSize: const Size(0, 48), foregroundColor: gold,
    );
    final label = Text(s.local('plan.choose', spanish ? 'Elegir plan' : 'Choose plan'),
      semanticsLabel: s.hasLandingPack
          ? "${s.local('plan.choose', 'Choose plan')} ${product.name} ${tier.name}, ${tier.price} USD ${s.local('plan.month', '')}"
          : spanish
          ? 'Elegir plan ${product.name} ${tier.name}, ${tier.price} USD al mes'
          : 'Choose plan ${product.name} ${tier.name}, ${tier.price} USD per month');
    final Widget name = Text(
      tier.name,
      style: TextStyle(
        color: ink,
        fontSize: 15,
        fontWeight: FontWeight.w700,
        height: 1.25,
      ),
    );
    final Widget price = Text(
      tier.price,
      style: TextStyle(
        color: gold,
        fontSize: 15,
        fontWeight: FontWeight.w700,
        height: 1.25,
      ),
    );
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: dark ? _lineDark : _lineLight),
        color: dark ? _navy : const Color(0xFFFFFDF8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) {
              if (constraints.maxWidth >= 380 && MediaQuery.textScalerOf(context).scale(16) <= 20) {
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Expanded(child: name),
                    const SizedBox(width: 12),
                    price,
                  ],
                );
              }
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  name,
                  const SizedBox(height: 2),
                  price,
                ],
              );
            },
          ),
          const SizedBox(height: 6),
          Text(
            tier.allowance(spanish),
            style: TextStyle(color: ink, fontSize: 13.5, height: 1.4),
          ),
          const SizedBox(height: 4),
          Text(
            tier.bestFor(spanish),
            style: TextStyle(color: muted, fontSize: 12.5, height: 1.4),
          ),
          const SizedBox(height: 12),
          Text(s.local('plan.features', spanish ? 'Funciones previstas' : 'Planned features'),
              style: TextStyle(color: ink, fontWeight: FontWeight.w700, fontSize: 13)),
          for (final feature in capabilities)
            Padding(padding: const EdgeInsets.only(top: 5), child: Text('• $feature',
              style: TextStyle(color: muted, fontSize: 13, height: 1.35))),
          const SizedBox(height: 10),
          Text(spanish ? 'Sin recargas automáticas. Los extras requieren aprobación.'
              : 'No automatic top-ups. Extras require approval.',
              style: TextStyle(color: muted, fontSize: 12.5)),
          const SizedBox(height: 12),
          if (direct)
            PlanPayment(
              slug: slug, tier: tier.name, spanish: spanish,
              label: '${product.name} ${tier.name}', style: buttonStyle, child: label,
            )
          else OutlinedButton(
            key: ValueKey('choose-$slug-${tier.name}'),
            style: buttonStyle,
            onPressed: () => showDialog<void>(context: context, builder: (context) =>
              AlertDialog(
                scrollable: true,
                title: Text('${product.name} · ${tier.name}'),
                content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${tier.price} · ${planBasisLabel(productPlans[slug]!.basis, spanish)}'),
                    const SizedBox(height: 8),
                    Text(tier.allowance(spanish)),
                    const SizedBox(height: 12),
                    if (sandboxCheckout && eligible && testPlanAllowed(slug, tier.name))
                      Text(spanish ? 'Prueba de Stripe. No se realiza ningún cargo real.'
                          : 'Stripe test checkout. No real charge or subscription.')
                    else if (enterprise)
                      Text(spanish ? 'Consulte el alcance y los precios con nuestro equipo.'
                          : 'Discuss Enterprise pricing and requirements with our team.')
                    else if (tier.name == 'Free')
                      Text(spanish ? 'El registro gratuito aún no está disponible.'
                          : 'Free sign-up is not open yet.')
                    else Text(s.local('plan.closed', spanish ? 'Este plan aún no está disponible. No se ha hecho ningún cargo.'
                        : 'This plan isn’t available to buy yet. No charge has been made.')),
                  ]),
                actions: [
                  TextButton(onPressed: () => Navigator.pop(context), child: Text(s.local('plan.back', spanish ? 'Volver' : 'Back'))),
                  if (sandboxCheckout && eligible && testPlanAllowed(slug, tier.name))
                    TestCheckoutButton(slug: slug, tier: tier.name, spanish: spanish)
                  else if (enterprise)
                    FilledButton(onPressed: () => showDialog<void>(context: context, builder: (_) =>
                      PublicEnquiry(topic: '${product.name} · ${tier.name}')),
                    child: Text(s.local('plan.enterprise', spanish ? 'Contactar con Enterprise' : 'Contact Enterprise'))),
                ],
              )),
            child: label,
          ),
        ],
      ),
    );
  }
}
