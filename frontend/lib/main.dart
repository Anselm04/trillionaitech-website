import 'package:flutter/material.dart';

void main() {
  runApp(const TrillionAiApp());
}

class TrillionAiApp extends StatelessWidget {
  const TrillionAiApp({super.key});

  @override
  Widget build(BuildContext context) {
    const gold = Color(0xFFB99745);
    const cream = Color(0xFFF8F4E8);
    const charcoal = Color(0xFF171717);

    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'TrillionAi Tech',
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: cream,
        colorScheme: ColorScheme.fromSeed(
          seedColor: gold,
          brightness: Brightness.light,
        ),
        textTheme: ThemeData.light().textTheme.apply(
              bodyColor: charcoal,
              displayColor: charcoal,
            ),
      ),
      home: const HomePage(),
    );
  }
}

class Product {
  const Product({
    required this.title,
    required this.subtitle,
    required this.price,
    required this.badge,
  });

  final String title;
  final String subtitle;
  final String price;
  final String badge;
}

const products = <Product>[
  Product(
    title: 'AI Business Starter Kit',
    subtitle:
        'A practical workbook and planning system for turning an idea into a structured online business.',
    price: 'NZ\$29',
    badge: 'START HERE',
  ),
  Product(
    title: '30-Day AI Content & Marketing Planner',
    subtitle:
        'Plan a month of useful content, campaigns, calls-to-action and performance tracking.',
    price: 'NZ\$19',
    badge: 'POPULAR',
  ),
  Product(
    title: 'TrillionAi Digital Business Bundle',
    subtitle:
        'The complete starter bundle with business planning, content systems and launch resources.',
    price: 'NZ\$69',
    badge: 'BEST VALUE',
  ),
];

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  static const gold = Color(0xFFB99745);
  static const cream = Color(0xFFF8F4E8);
  static const charcoal = Color(0xFF171717);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SelectionArea(
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(child: _Header()),
            SliverToBoxAdapter(child: _Hero()),
            SliverToBoxAdapter(child: _TrustStrip()),
            SliverToBoxAdapter(child: _ProductsSection()),
            SliverToBoxAdapter(child: _AffiliateSection()),
            SliverToBoxAdapter(child: _ComingSoonSection()),
            SliverToBoxAdapter(child: _EmailSection()),
            SliverToBoxAdapter(child: _Footer()),
          ],
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      color: HomePage.cream,
      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 16),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final compact = constraints.maxWidth < 760;
          return Row(
            children: [
              const _BrandMark(),
              const Spacer(),
              if (!compact) ...[
                const _NavLink('Shop'),
                const _NavLink('Resources'),
                const _NavLink('Apps'),
                const _NavLink('About'),
                const SizedBox(width: 18),
              ],
              FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: HomePage.gold,
                  foregroundColor: Colors.white,
                ),
                onPressed: () {},
                child: const Text('Shop now'),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _BrandMark extends StatelessWidget {
  const _BrandMark();

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 52,
          height: 52,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: HomePage.gold, width: 2),
          ),
          alignment: Alignment.center,
          child: const Text(
            'TT',
            style: TextStyle(
              color: HomePage.gold,
              fontWeight: FontWeight.w800,
              fontSize: 18,
              letterSpacing: -2,
            ),
          ),
        ),
        const SizedBox(width: 12),
        const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'TRILLIONAI TECH',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                letterSpacing: 1.2,
              ),
            ),
            Text(
              'Digital products • AI tools',
              style: TextStyle(fontSize: 11, color: Colors.black54),
            ),
          ],
        ),
      ],
    );
  }
}

class _NavLink extends StatelessWidget {
  const _NavLink(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: () {},
      child: Text(label, style: const TextStyle(color: HomePage.charcoal)),
    );
  }
}

class _Hero extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFF111111),
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 86),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1120),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final narrow = constraints.maxWidth < 800;
              final copy = Column(
                crossAxisAlignment:
                    narrow ? CrossAxisAlignment.center : CrossAxisAlignment.start,
                children: [
                  const Text(
                    'BUILD SMARTER. CREATE FASTER. GROW WITH AI.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: HomePage.gold,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 1.4,
                    ),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    'AI-powered digital products, practical tools and resources for modern creators and businesses.',
                    textAlign: narrow ? TextAlign.center : TextAlign.left,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 44,
                      height: 1.08,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 22),
                  Text(
                    'Start with ready-to-use products today, discover recommended tools, and follow TrillionAi as our software platform grows.',
                    textAlign: narrow ? TextAlign.center : TextAlign.left,
                    style: const TextStyle(
                      color: Colors.white70,
                      fontSize: 18,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 30),
                  Wrap(
                    alignment: narrow ? WrapAlignment.center : WrapAlignment.start,
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: HomePage.gold,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 24,
                            vertical: 18,
                          ),
                        ),
                        onPressed: () {},
                        child: const Text('Shop digital products'),
                      ),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: const BorderSide(color: Colors.white54),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 24,
                            vertical: 18,
                          ),
                        ),
                        onPressed: () {},
                        child: const Text('Browse free resources'),
                      ),
                    ],
                  ),
                ],
              );

              if (narrow) return copy;

              return Row(
                children: [
                  Expanded(flex: 6, child: copy),
                  const SizedBox(width: 56),
                  Expanded(
                    flex: 4,
                    child: Container(
                      height: 360,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(28),
                        gradient: const LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [Color(0xFF2B2B2B), Color(0xFF111111)],
                        ),
                        border: Border.all(color: HomePage.gold, width: 1),
                      ),
                      padding: const EdgeInsets.all(28),
                      child: const Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.auto_awesome,
                            color: HomePage.gold,
                            size: 68,
                          ),
                          SizedBox(height: 22),
                          Text(
                            'TRILLIONAI\nDIGITAL',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 2,
                            ),
                          ),
                          SizedBox(height: 14),
                          Text(
                            'Products • Tools • Automation',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: Colors.white60),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _TrustStrip extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      color: Colors.white,
      child: const Wrap(
        alignment: WrapAlignment.center,
        spacing: 36,
        runSpacing: 16,
        children: [
          _TrustItem(Icons.bolt, 'Instant digital delivery'),
          _TrustItem(Icons.lock_outline, 'Secure checkout'),
          _TrustItem(Icons.public, 'Built for global customers'),
          _TrustItem(Icons.auto_awesome, 'AI-powered resources'),
        ],
      ),
    );
  }
}

class _TrustItem extends StatelessWidget {
  const _TrustItem(this.icon, this.text);

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, color: HomePage.gold, size: 20),
        const SizedBox(width: 8),
        Text(text, style: const TextStyle(fontWeight: FontWeight.w600)),
      ],
    );
  }
}

class _ProductsSection extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return _Section(
      eyebrow: 'DIGITAL PRODUCTS',
      title: 'Start with something useful today.',
      subtitle:
          'Practical products designed to save time, create clarity and help turn ideas into action.',
      child: LayoutBuilder(
        builder: (context, constraints) {
          final width = constraints.maxWidth;
          final columns = width >= 980 ? 3 : (width >= 640 ? 2 : 1);
          final cardWidth = (width - ((columns - 1) * 18)) / columns;
          return Wrap(
            spacing: 18,
            runSpacing: 18,
            children: [
              for (final product in products)
                SizedBox(
                  width: cardWidth,
                  child: _ProductCard(product: product),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  const _ProductCard({required this.product});

  final Product product;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(minHeight: 340),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: const Color(0xFFE6DDC6)),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            height: 128,
            width: double.infinity,
            color: const Color(0xFF191919),
            padding: const EdgeInsets.all(22),
            alignment: Alignment.centerLeft,
            child: Row(
              children: [
                const Icon(Icons.auto_awesome, color: HomePage.gold, size: 38),
                const Spacer(),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: HomePage.gold,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    product.badge,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  product.title,
                  style: const TextStyle(
                    fontSize: 22,
                    height: 1.15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  product.subtitle,
                  style: const TextStyle(height: 1.5, color: Colors.black66),
                ),
                const SizedBox(height: 20),
                Row(
                  children: [
                    Text(
                      product.price,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: HomePage.gold,
                      ),
                    ),
                    const Spacer(),
                    TextButton(
                      onPressed: () {},
                      child: const Text('View product'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _AffiliateSection extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return _Section(
      dark: true,
      eyebrow: 'RECOMMENDED TOOLS',
      title: 'Use the tools we trust for building and growing online.',
      subtitle:
          'Transparent recommendations for software, services and resources. Affiliate relationships will always be disclosed.',
      child: Wrap(
        spacing: 16,
        runSpacing: 16,
        children: const [
          _FeatureTile(
            icon: Icons.storefront_outlined,
            title: 'Commerce',
            text: 'Tools for selling digital products and running online stores.',
          ),
          _FeatureTile(
            icon: Icons.campaign_outlined,
            title: 'Marketing',
            text: 'Platforms for content, email, analytics and audience growth.',
          ),
          _FeatureTile(
            icon: Icons.smart_toy_outlined,
            title: 'AI & Automation',
            text: 'AI services and automation tools tested against real workflows.',
          ),
        ],
      ),
    );
  }
}

class _ComingSoonSection extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return _Section(
      eyebrow: 'TRILLIONAI SOFTWARE',
      title: 'The original technology vision stays.',
      subtitle:
          'Our apps and AI automation products remain part of the roadmap. Digital commerce gives TrillionAi a revenue engine while those products mature.',
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(28),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: const Color(0xFFE6DDC6)),
        ),
        child: const Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 24,
          runSpacing: 20,
          children: [
            SizedBox(
              width: 600,
              child: Text(
                'Apps & Software — Coming Soon\n\nTrillionAi is building software and automation products designed to make complex digital work easier.',
                style: TextStyle(fontSize: 18, height: 1.55),
              ),
            ),
            Icon(Icons.rocket_launch_outlined, color: HomePage.gold, size: 56),
          ],
        ),
      ),
    );
  }
}

class _EmailSection extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      color: HomePage.gold,
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 64),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 840),
          child: Column(
            children: [
              const Text(
                'Get useful AI and digital-business resources.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 34,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                'Join the TrillionAi list for product releases, practical guides and new resources.',
                textAlign: TextAlign.center,
                style: TextStyle(color: Colors.white, fontSize: 17),
              ),
              const SizedBox(height: 24),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: TextField(
                  decoration: InputDecoration(
                    hintText: 'Email address',
                    filled: true,
                    fillColor: Colors.white,
                    suffixIcon: Padding(
                      padding: const EdgeInsets.all(5),
                      child: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFF181818),
                        ),
                        onPressed: () {},
                        child: const Text('Join'),
                      ),
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide.none,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FeatureTile extends StatelessWidget {
  const _FeatureTile({
    required this.icon,
    required this.title,
    required this.text,
  });

  final IconData icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 330,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: const Color(0xFF1B1B1B),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.white12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: HomePage.gold, size: 34),
          const SizedBox(height: 16),
          Text(
            title,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 21,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            text,
            style: const TextStyle(color: Colors.white70, height: 1.5),
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.child,
    this.dark = false,
  });

  final String eyebrow;
  final String title;
  final String subtitle;
  final Widget child;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final foreground = dark ? Colors.white : HomePage.charcoal;
    return Container(
      color: dark ? const Color(0xFF111111) : HomePage.cream,
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 72),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1120),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                eyebrow,
                style: const TextStyle(
                  color: HomePage.gold,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.5,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                title,
                style: TextStyle(
                  color: foreground,
                  fontSize: 34,
                  height: 1.15,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 780),
                child: Text(
                  subtitle,
                  style: TextStyle(
                    color: dark ? Colors.white70 : Colors.black66,
                    fontSize: 17,
                    height: 1.5,
                  ),
                ),
              ),
              const SizedBox(height: 34),
              child,
            ],
          ),
        ),
      ),
    );
  }
}

class _Footer extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFF0D0D0D),
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 44),
      child: const Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: 1120),
          child: Column(
            children: [
              _BrandMark(),
              SizedBox(height: 24),
              Text(
                '© TrillionAi Tech • Owner: Anselm Perkins\ntrillionaitech.com',
                textAlign: TextAlign.center,
                style: TextStyle(color: Colors.white54, height: 1.6),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
