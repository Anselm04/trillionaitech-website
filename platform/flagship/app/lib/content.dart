/// Editorial content for the TrillionAI Tech flagship website.
///
/// Everything a visitor reads lives here, so copy can be corrected in one place
/// without touching layout. Nothing in this file claims a product is available,
/// priced or released: every product carries an honest stage label, and the
/// legal pages describe only what the website actually does.
library;

/// New projects and general questions.
const String publicEmail = 'hello@trillionaitech.com';

/// Existing digital purchases keep their original support route and policy.
const String purchaseSupportEmail = 'support@trillionaitech.com';
const String refundPolicyUrl = 'https://trillionaitech.com/refunds.html';

/// Only these two public destinations may be handed to an email app. The link
/// has no query string, so it cannot contain a form value, a brief or a chat.
enum PublicMailbox {
  enquiries(publicEmail),
  purchases(purchaseSupportEmail);

  const PublicMailbox(this.address);
  final String address;

  Uri get uri => Uri(scheme: 'mailto', path: address);

  static PublicMailbox? forAddress(String address) {
    for (final mailbox in values) {
      if (mailbox.address == address) return mailbox;
    }
    return null;
  }
}

/// A navigation target.
class NavItem {
  const NavItem(this.label, this.path);
  final String label;
  final String path;
}

/// Primary navigation, in the order it appears in the header.
const List<NavItem> navRoutes = <NavItem>[
  NavItem('Ecosystem', '/ecosystem'),
  NavItem('Products', '/products'),
  NavItem('Services', '/services'),
  NavItem('Solutions', '/solutions'),
  NavItem('Industries', '/industries'),
  NavItem('Portfolio', '/portfolio'),
  NavItem('About', '/about'),
  NavItem('FAQ', '/faq'),
  NavItem('Contact', '/contact'),
];

/// Footer navigation. Legal pages live here rather than in the header.
const List<NavItem> footerRoutes = <NavItem>[
  NavItem('Privacy', '/privacy'),
  NavItem('Terms', '/terms'),
  NavItem('AI and automation', '/ai-and-automation'),
  NavItem('Custom development', '/custom-development'),
  NavItem('Security and trust', '/security-and-trust'),
  NavItem('Product roadmap', '/roadmap'),
];

/// Every static route the public site publishes.
///
/// `/` is the home page and is rendered by the shell itself, so it is listed
/// here for completeness but is not routed through `screenFor`.
const List<String> appRoutes = <String>[
  '/',
  '/ecosystem',
  '/products',
  '/services',
  '/solutions',
  '/industries',
  '/portfolio',
  '/about',
  '/faq',
  '/contact',
  '/ai-and-automation',
  '/custom-development',
  '/security-and-trust',
  '/roadmap',
  '/privacy',
  '/terms',
];

/// Every route the site publishes, including one page per product and service.
List<String> get allRoutes => <String>[
      ...appRoutes,
      for (final Product p in products) p.path,
      for (final Service s in services) s.path,
    ];

/// One flagship product.
///
/// `stage` is the machine-readable development state and `stageLabel` is what a
/// visitor reads. Both exist so the label can never drift from the state.
class Product {
  const Product({
    required this.slug,
    required this.name,
    required this.tagline,
    required this.summary,
    required this.capabilities,
    required this.stage,
    required this.stageLabel,
    required this.useCase,
  });

  final String slug;
  final String name;
  final String tagline;
  final String summary;
  final List<String> capabilities;
  final String stage;
  final String stageLabel;
  final String useCase;

  String get path => '/products/$slug';
}

/// The nine flagship products, in the order they appear on the site.
///
/// Seven are in development and two are planned. None is for sale, certified or released, and
/// no release date is stated because none has been agreed.
const List<Product> products = <Product>[
  Product(
    slug: 'appforge',
    name: 'AppForge',
    tagline: 'Bring your ideas to life.',
    summary:
        'Website, application and custom software development. AppForge is the '
        'build surface of the ecosystem: the place a business brief becomes a '
        'working product.',
    capabilities: <String>[
      'Marketing websites and business sites',
      'Web applications and internal tools',
      'Mobile applications for iOS and Android',
      'Custom software and SaaS platforms',
      'Digital product creation from a written brief',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'A fencing contractor writes down how quotes are handled today. '
        'AppForge is intended to turn that description into a quote tracker '
        'that matches the way the work actually runs.',
  ),
  Product(
    slug: 'marketing',
    name: 'TrillionAI Marketing',
    tagline: 'Reach more customers and grow your business.',
    summary:
        'Marketing, advertising, branding, customer acquisition, social media, '
        'campaigns, lead generation and marketing automation.',
    capabilities: <String>[
      'Campaign planning and scheduling',
      'Brand and messaging support',
      'Lead capture and follow-up',
      'Social media content planning',
      'Marketing automation',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'A cafe wants more weekday trade. Marketing is intended to hold the '
        'campaign, the audience and the follow-up in one place so nothing is '
        'sent twice and nothing is forgotten.',
  ),
  Product(
    slug: 'manager',
    name: 'TrillionAI Manager',
    tagline: 'Bring your entire business together.',
    summary:
        'Business management, administration, customer relationships, staff '
        'coordination, scheduling, workflow automation and operational '
        'intelligence.',
    capabilities: <String>[
      'Customer and contact records',
      'Scheduling and staff coordination',
      'Operational workflows',
      'Planned: finance administration and invoicing',
      'Planned: inventory, procurement and logistics',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'A workshop runs three jobs at once. Manager is intended to show what '
        'is queued, what is in progress and what is ready, without a whiteboard '
        'and a phone call.',
  ),
  Product(
    slug: 'testlab',
    name: 'TrillionAI TestLab',
    tagline: 'Build with greater confidence.',
    summary:
        'Software testing, quality assurance, compatibility testing, '
        'reliability, performance analysis, verification and whole-system '
        'assurance.',
    capabilities: <String>[
      'Functional and regression testing',
      'Compatibility checks across devices',
      'Performance and reliability analysis',
      'Structured test evidence',
      'Pre-release verification',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'Before a release, TestLab is intended to record what was tested, on '
        'what, and what the result was, so a decision to ship rests on evidence '
        'rather than opinion.',
  ),
  Product(
    slug: 'trillionengine',
    name: 'TrillionEngine',
    tagline: 'Create extraordinary gaming worlds.',
    summary:
        'Game development, game creation, interactive entertainment, immersive '
        'digital experiences and advanced gaming technology. This is a tool for '
        'building games, not for playing them.',
    capabilities: <String>[
      'Interactive scene and world building',
      'Gameplay prototyping',
      'Asset and content pipelines',
      'Performance profiling for real-time work',
      'Publishing preparation',
    ],
    stage: 'planned',
    stageLabel: 'Planned',
    useCase:
        'A small studio wants a playable prototype before committing to a full '
        'build. TrillionEngine is intended to get to something playable early, '
        'then grow it.',
  ),
  Product(
    slug: 'audit',
    name: 'TrillionAI Audit',
    tagline: 'Understand, verify and strengthen your operations.',
    summary:
        'Auditing, accountability, evidence management, risk analysis and '
        'compliance support.',
    capabilities: <String>[
      'Evidence collection and retention',
      'Traceable records of what changed and when',
      'Risk identification',
      'Structured reporting',
      'Compliance support material',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'A business is asked to show how a decision was made. Audit is '
        'intended to make that answer findable instead of reconstructed from '
        'memory and scattered email.',
  ),
  Product(
    slug: 'observability',
    name: 'TrillionAI Observability',
    tagline: 'See what matters across your systems.',
    summary:
        'Monitoring, analytics, telemetry, system intelligence, performance '
        'analysis and operational visibility.',
    capabilities: <String>[
      'Uptime and availability monitoring',
      'Performance telemetry',
      'Alerting on thresholds',
      'Operational dashboards',
      'Trend analysis over time',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'A booking system slows down on Monday mornings. Observability is '
        'intended to show when it happens and what changed, rather than waiting '
        'for a customer to complain.',
  ),
  Product(
    slug: 'education',
    name: 'TrillionAI Education',
    tagline: 'Build knowledge. Unlock potential.',
    summary:
        'Education, training, practical skills development, software '
        'engineering, AI learning and professional development.',
    capabilities: <String>[
      'Practical software engineering material',
      'Applied AI learning',
      'Structured courses and exercises',
      'Professional development pathways',
      'Team training',
    ],
    stage: 'planned',
    stageLabel: 'Planned',
    useCase:
        'A team inherits a codebase it did not write. Education is intended to '
        'build the specific skills that codebase needs, rather than a generic '
        'course.',
  ),
  Product(
    slug: 'trillionos-security',
    name: 'TrillionOS-Security',
    tagline: 'Protect what you have worked to build.',
    summary:
        'Cybersecurity, application protection, infrastructure protection, '
        'digital asset protection and security assurance.',
    capabilities: <String>[
      'Application and infrastructure review',
      'Access control guidance',
      'Vulnerability identification',
      'Security assurance reporting',
      'Protection planning',
    ],
    stage: 'in_development',
    stageLabel: 'In development',
    useCase:
        'A business stores customer records it has never classified. '
        'TrillionOS-Security is intended to establish what is held, who can '
        'reach it, and what needs to change first.',
  ),
];

/// Look up a product by its URL slug. Returns null for an unknown slug so the
/// router can show a not-found page instead of guessing.
Product? productBySlug(String slug) {
  for (final Product p in products) {
    if (p.slug == slug) return p;
  }
  return null;
}

/// One commissionable service.
class Service {
  const Service({
    required this.slug,
    required this.name,
    required this.summary,
    required this.includes,
    required this.moves,
  });

  final String slug;
  final String name;
  final String summary;

  /// What a typical engagement covers.
  final List<String> includes;

  /// What changes the cost. No figures are stated anywhere on the site.
  final List<String> moves;

  String get path => '/services/$slug';

  /// The intake uses one identifier for both products and services. Keep the
  /// product's existing identifier when the two public URLs share a slug.
  String get enquirySubject =>
      productBySlug(slug) == null ? slug : 'service-$slug';
}

/// The services a customer can commission today.
const List<Service> services = <Service>[
  Service(
    slug: 'website-development',
    name: 'Website development',
    summary:
        'A new website built around what the business actually does, not a '
        'template with the name swapped.',
    includes: <String>[
      'Discovery conversation and written scope',
      'Design and build',
      'Responsive layouts for phone, tablet and desktop',
      'Accessibility and search basics',
      'Handover with documentation',
    ],
    moves: <String>[
      'How many pages and templates are needed',
      'Whether content is written for you or supplied',
      'Any booking, payment or account features',
      'Whether existing content has to be migrated',
    ],
  ),
  Service(
    slug: 'website-redesign',
    name: 'Website redesign',
    summary:
        'Rebuilding a site that no longer reflects the business, without losing '
        'the search visibility it has earned.',
    includes: <String>[
      'Review of the current site and its traffic',
      'Redirect plan for every changed address',
      'New design and build',
      'Content review',
      'Post-launch checks',
    ],
    moves: <String>[
      'How much existing content has to be preserved',
      'How many addresses change',
      'Whether the site is on an unfamiliar platform',
      'How much downtime is tolerable',
    ],
  ),
  Service(
    slug: 'mobile-apps',
    name: 'Mobile app development',
    summary:
        'An app for iOS and Android that does one job properly, rather than '
        'everything badly.',
    includes: <String>[
      'Scope and platform decisions',
      'Design and build',
      'Store submission preparation',
      'Testing on real devices',
      'Release and update planning',
    ],
    moves: <String>[
      'Whether one codebase or two is appropriate',
      'Whether the app works offline',
      'Which device features it needs to reach',
      'Whether accounts and sync are required',
    ],
  ),
  Service(
    slug: 'custom-software',
    name: 'Custom software',
    summary:
        'Software for the part of the business that no off-the-shelf product '
        'fits.',
    includes: <String>[
      'Process mapping with the people who do the work',
      'Data model and integration design',
      'Build and staged rollout',
      'Training and documentation',
      'Support arrangement',
    ],
    moves: <String>[
      'How many systems it must talk to',
      'How much historical data must move across',
      'How many roles and permissions are involved',
      'Whether it replaces or sits beside existing tools',
    ],
  ),
  Service(
    slug: 'game-development',
    name: 'Game development',
    summary:
        'Interactive experiences and games, from a playable prototype through '
        'to a release build.',
    includes: <String>[
      'Concept and prototype',
      'Art and audio direction',
      'Gameplay build',
      'Performance work',
      'Release preparation',
    ],
    moves: <String>[
      'The scope of the world and its content',
      'Which platforms it must run on',
      'Whether multiplayer is required',
      'How much original art and audio is needed',
    ],
  ),
  Service(
    slug: 'business-automation',
    name: 'Business automation',
    summary:
        'Removing the copying, chasing and re-typing that happens between the '
        'tools a business already owns.',
    includes: <String>[
      'Map of the current process',
      'Identification of what can safely be automated',
      'Integration build',
      'Human checkpoints where they matter',
      'Monitoring so failures are visible',
    ],
    moves: <String>[
      'How many systems are involved',
      'Whether those systems offer an interface to work with',
      'How much human approval must be retained',
      'How much exception handling is needed',
    ],
  ),
  Service(
    slug: 'marketing',
    name: 'Marketing and customer acquisition',
    summary:
        'Getting found by the people who are already looking, and following up '
        'properly when they get in touch.',
    includes: <String>[
      'Positioning and message',
      'Channel plan',
      'Campaign build',
      'Enquiry handling and follow-up',
      'Reporting on what was sent and what happened',
    ],
    moves: <String>[
      'How many channels are in scope',
      'Whether content has to be produced',
      'How much of the follow-up is automated',
      'Whether paid placement is involved',
    ],
  ),
  Service(
    slug: 'security-review',
    name: 'Security and infrastructure review',
    summary:
        'An honest look at what is exposed, who can reach it, and what to fix '
        'first.',
    includes: <String>[
      'Inventory of systems and data',
      'Access review',
      'Configuration and dependency checks',
      'Prioritised findings',
      'Remediation plan',
    ],
    moves: <String>[
      'How many systems and environments are in scope',
      'Whether testing against live systems is permitted',
      'How much evidence is required for compliance',
      'How quickly findings must be remediated',
    ],
  ),
];

/// Look up a service by its URL slug.
Service? serviceBySlug(String slug) {
  for (final Service s in services) {
    if (s.slug == slug) return s;
  }
  return null;
}

/// One industry the ecosystem is intended to support.
class Industry {
  const Industry(this.name, this.detail);
  final String name;
  final String detail;
}

/// Industries shown on the site. These are examples, not limits.
const List<Industry> industries = <Industry>[
  Industry('Construction and trades',
      'Quotes, job scheduling, site records and progress updates.'),
  Industry('Manufacturing',
      'Work orders, production tracking, quality checks and stock.'),
  Industry('Distribution',
      'Orders, dispatch, stock levels and supplier coordination.'),
  Industry('Retail',
      'Stock, pricing, staff rosters and customer follow-up.'),
  Industry('E-commerce',
      'Catalogue, checkout, fulfilment and returns handling.'),
  Industry('Restaurants and cafes',
      'Bookings, menus, orders and supplier ordering.'),
  Industry('Hospitality',
      'Reservations, guest communication and housekeeping coordination.'),
  Industry('Tourism',
      'Availability, bookings, itineraries and seasonal demand.'),
  Industry('Agriculture and horticulture',
      'Seasonal planning, crop records, compliance and equipment.'),
  Industry('Healthcare and wellness',
      'Appointments, records and consent, with human oversight throughout.'),
  Industry('Education',
      'Enrolment, course delivery, assessment and progress reporting.'),
  Industry('Automotive',
      'Job cards, parts, service history and workshop scheduling.'),
  Industry('Transport and logistics',
      'Routes, dispatch, delivery confirmation and driver communication.'),
  Industry('Property',
      'Listings, viewings, maintenance requests and tenancy records.'),
  Industry('Professional services',
      'Engagements, time, documents and client communication.'),
  Industry('Creative industries',
      'Projects, revisions, approvals and delivery.'),
  Industry('Gaming and entertainment',
      'Production pipelines, playtesting and release coordination.'),
  Industry('Technology',
      'Product delivery, testing, monitoring and support.'),
  Industry('Enterprise operations',
      'Multi-branch coordination, reporting and governance.'),
  Industry('Local services',
      'Enquiries, quotes, bookings and repeat business.'),
];

/// One portfolio concept. These are design concepts, not delivered client work.
class PortfolioConcept {
  const PortfolioConcept({
    required this.name,
    required this.kind,
    required this.description,
    required this.serviceSlug,
  });

  final String name;
  final String kind;
  final String description;
  final String serviceSlug;
}

/// Six design concepts. Every one is labelled as a concept on the site.
const List<PortfolioConcept> portfolioConcepts = <PortfolioConcept>[
  PortfolioConcept(
    name: 'Luxury corporate site',
    kind: 'Design concept',
    description:
        'A restrained corporate presence with large imagery, editorial '
        'typography and a single clear enquiry path.',
    serviceSlug: 'website-development',
  ),
  PortfolioConcept(
    name: 'Trades site',
    kind: 'Design concept',
    description:
        'A service business site built around a quote request, with the areas '
        'covered and recent work shown plainly.',
    serviceSlug: 'website-development',
  ),
  PortfolioConcept(
    name: 'Restaurant site',
    kind: 'Design concept',
    description:
        'Menus, opening hours and table bookings, readable on a phone in a '
        'hurry.',
    serviceSlug: 'website-development',
  ),
  PortfolioConcept(
    name: 'E-commerce storefront',
    kind: 'Design concept',
    description:
        'A product catalogue with filtering, a clear basket and a checkout that '
        'does not lose the buyer.',
    serviceSlug: 'website-development',
  ),
  PortfolioConcept(
    name: 'Mobile app',
    kind: 'Design concept',
    description:
        'A focused app that does one job well, with offline tolerance and a '
        'short path to the main action.',
    serviceSlug: 'mobile-apps',
  ),
  PortfolioConcept(
    name: 'Game world',
    kind: 'Design concept',
    description:
        'An interactive environment concept showing lighting, depth and a '
        'playable core loop.',
    serviceSlug: 'game-development',
  ),
];

/// One frequently asked question.
class Faq {
  const Faq(this.question, this.answer);
  final String question;
  final String answer;
}

/// Questions answered honestly, including the awkward ones.
const List<Faq> faqs = <Faq>[
  Faq(
    'Are the products available now?',
    'No. Seven products are in development and two are planned. You can read what each one is '
        'intended to do and register interest, but nothing is for sale and no '
        'release date has been set.',
  ),
  Faq(
    'Can I book a consultation?',
    'Email $publicEmail to request a consultation. A time is reserved only after direct confirmation. The preview form does not book appointments. Talk to Our AI can reserve a test slot when a test calendar is open. This never reserves a real appointment.',
  ),
  Faq(
    'Can you work with software we already use?',
    'Usually. Tell us what you run now and what it does not do. Sometimes the '
        'right answer is to connect what you have rather than replace it.',
  ),
  Faq(
    'How much will it cost?',
    'Costs depend on the work. Email a short description to $publicEmail to request a written estimate.',
  ),
  Faq(
    'How do I register interest in a product?',
    'Email $publicEmail with the product name. The preview form is for fictional test details only. It does not register real interest.',
  ),
];

/// One stage of the business lifecycle.
class LifecycleStage {
  const LifecycleStage(this.step, this.name, this.description);
  final String step;
  final String name;
  final String description;
}

/// The ten stages shown in the lifecycle strip.
const List<LifecycleStage> lifecycleStages = <LifecycleStage>[
  LifecycleStage('01', 'Create', 'Work out what the business needs to do.'),
  LifecycleStage('02', 'Build', 'Make the thing that does it.'),
  LifecycleStage('03', 'Test', 'Check it works before anyone relies on it.'),
  LifecycleStage('04', 'Launch', 'Put it in front of real customers.'),
  LifecycleStage('05', 'Market', 'Help the people who need it find it.'),
  LifecycleStage('06', 'Manage', 'Run the day-to-day without guesswork.'),
  LifecycleStage('07', 'Automate', 'Stop doing the same task twice.'),
  LifecycleStage('08', 'Protect', 'Keep data and systems safe.'),
  LifecycleStage('09', 'Monitor', 'Notice problems before customers do.'),
  LifecycleStage('10', 'Grow', 'Add what the next stage needs.'),
];

/// About copy. Describes the studio, not a person, and claims no registration.
const List<String> aboutParagraphs = <String>[
  'TrillionAI Tech is a small software studio working out of Palmerston '
      'North, New Zealand.',
  'The work started with carving and hands-on engineering, where a mistake is '
      'visible immediately and the material does not care how good the idea '
      'was. That habit carried across: build the thing, use it, then improve '
      'it.',
  'The studio builds websites, applications, custom software and games for '
      'businesses that have a real problem to solve. The ecosystem described on '
      'this site is the longer-term work, and it is being built in the open so '
      'you can see what is ready and what is not.',
  'Every engagement starts with a conversation about what actually slows the '
      'business down, not with a list of features.',
];

/// Where human oversight stays, stated plainly rather than buried.
const List<String> oversightNotes = <String>[
  'Automation handles the repetitive parts. People keep the decisions.',
  'Financial, legal, healthcare and safety-critical decisions always retain a '
      'human checkpoint.',
  'Permissions are set per role, so access is granted deliberately rather than '
      'by default.',
  'Nothing is automated past the point where a person can still see what '
      'happened.',
];

/// One section of a legal page.
class Section {
  const Section(this.title, this.body);
  final String title;
  final String body;
}

/// Draft privacy sections. Describes only what this website actually does.
const List<Section> privacySections = <Section>[
  Section(
    'Enquiries in this preview',
    'Use fictional details only. The test form is normally closed. When '
        'enabled for local testing, it records your email address, chosen '
        'subject, message and consent choices in a local test database. '
        'For a real enquiry, email $publicEmail directly. The email link passes '
        'only the recipient address to your email app. You choose what to include '
        'and whether to send it.',
  ),
  Section(
    'Reply and marketing choices',
    'The form requires permission to reply about the enquiry. The separate '
        'marketing checkbox is optional and starts unchecked. You can leave it '
        'unchecked and still submit. The test form sends no email and adds '
        'nobody to a mailing list.',
  ),
  Section(
    'AI chat and test reservations',
    'Chat sends each message, language and topic to this site’s server. A local '
        'model selects a reply. The server does not save the conversation or '
        'send it to an outside AI provider. Use fictional details only. '
        'On confirmation the test calendar stores the selected time, name, '
        'email, consent time and reservation identifiers until the test operator '
        'clears it. An isolated test inbox can store a confirmation and an internal '
        'notice. Neither goes to a real email address. No marketing is triggered.',
  ),
  Section(
    'Your project brief',
    'The planner keeps your draft on this page. Copying it puts the text on '
        'your device’s clipboard. Reviewing it opens a form if testing is '
        'enabled. Only submitting that form sends the draft to the test server.',
  ),
  Section(
    'Browser preferences',
    'The site can save your language and light or dark appearance in your '
        'browser’s local storage. Clear the site’s data in your browser to '
        'remove those preferences.',
  ),
  Section(
    'Test records',
    'We use test records to check submissions and retries. The server stores '
        'a request identifier, receipt and submission time. After a network '
        'interruption, retrying unchanged details in the same form reuses the '
        'request identifier. Records remain '
        'until the test operator removes them or clears the test database.',
  ),
  Section(
    'Your choices',
    'We do not sell your details. To ask what we hold about you or request '
        'a correction or deletion, email $publicEmail.',
  ),
];

/// Draft terms sections. No prices, guarantees or delivery promises are made.
const List<Section> termsSections = <Section>[
  Section(
    'What this site is',
    'This website describes services that can be commissioned and products '
        'that are in development or planned. It is not an offer to sell any '
        'product.',
  ),
  Section(
    'Product availability',
    'Seven of the nine products listed are in development and two are planned. '
        'No product is available for purchase, and no release date is promised. '
        'Registering interest does not create a contract or reserve anything.',
  ),
  Section(
    'Enquiries and quotes',
    'Sending an enquiry starts a conversation. It does not create an '
        'agreement. Any work is covered by a separate written scope and cost, '
        'agreed before work begins. While this site is a preview, the form runs '
        'in isolated test mode and no enquiry is delivered.',
  ),
  Section(
    'No guaranteed outcomes',
    'No revenue, ranking, performance or business outcome is guaranteed. Any '
        'figures discussed are estimates.',
  ),
  Section(
    'Portfolio concepts',
    'Work shown in the portfolio is original design concept material, not '
        'delivered client work, and is labelled as such.',
  ),
  Section(
    'Draft status',
    'These terms are a draft written against what the website currently does. '
        'They must be reviewed by the business owner before publication.',
  ),
];
