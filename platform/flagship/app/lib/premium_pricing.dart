// Owner-specified premium subscription schedule for the nine flagship products.
//
// STATUS: PROPOSED - NOT LIVE.
//
// The owner's directive states that these prices require owner confirmation
// before implementation. Until that confirmation is recorded nothing here is
// displayed, charged or wired into checkout: `premiumPricingConfirmed` stays
// false, `product_plans.dart` keeps the figures the live site shows today, and
// no Stripe price is created or changed.
//
// Every figure is USD per month, excluding applicable taxes. Enterprise is a
// minimum starting price under a written contract, not an unrestricted
// fixed-price contract. No tier is free and no tier is unlimited.

/// One tier of the premium schedule.
class PremiumTier {
  const PremiumTier({
    required this.name,
    required this.monthlyUsd,
    this.enterprise = false,
  });

  /// Tier name. A product identifier, so it is never translated.
  final String name;

  /// Monthly price in whole US dollars. For an enterprise tier this is the
  /// minimum starting price.
  final int monthlyUsd;

  /// True when the figure is a starting price under a written contract.
  final bool enterprise;

  /// The price as it is written on a card, e.g. `$199` or `From $4,999`.
  String get price => enterprise ? 'From \$$monthlyUsd' : '\$$monthlyUsd';
}

/// The four tier names, in ascending order, shared by all nine products.
const List<String> premiumTierNames = <String>[
  'Starter',
  'Professional',
  'Business',
  'Enterprise',
];

/// False until the owner confirms this schedule in writing. Wiring, display
/// and Stripe price creation must all stay behind this flag.
const bool premiumPricingConfirmed = false;

/// The nine products, keyed by the catalogue slug.
const Map<String, List<PremiumTier>> premiumPlans = <String, List<PremiumTier>>{
  'appforge': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 199),
    PremiumTier(name: 'Professional', monthlyUsd: 599),
    PremiumTier(name: 'Business', monthlyUsd: 1499),
    PremiumTier(name: 'Enterprise', monthlyUsd: 4999, enterprise: true),
  ],
  'marketing': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 299),
    PremiumTier(name: 'Professional', monthlyUsd: 899),
    PremiumTier(name: 'Business', monthlyUsd: 2499),
    PremiumTier(name: 'Enterprise', monthlyUsd: 7499, enterprise: true),
  ],
  'manager': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 249),
    PremiumTier(name: 'Professional', monthlyUsd: 749),
    PremiumTier(name: 'Business', monthlyUsd: 1999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 5999, enterprise: true),
  ],
  'testlab': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 499),
    PremiumTier(name: 'Professional', monthlyUsd: 1499),
    PremiumTier(name: 'Business', monthlyUsd: 4999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 14999, enterprise: true),
  ],
  'trillionengine': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 299),
    PremiumTier(name: 'Professional', monthlyUsd: 999),
    PremiumTier(name: 'Business', monthlyUsd: 2999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 9999, enterprise: true),
  ],
  'audit': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 499),
    PremiumTier(name: 'Professional', monthlyUsd: 1999),
    PremiumTier(name: 'Business', monthlyUsd: 4999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 19999, enterprise: true),
  ],
  'observability': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 299),
    PremiumTier(name: 'Professional', monthlyUsd: 999),
    PremiumTier(name: 'Business', monthlyUsd: 2999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 9999, enterprise: true),
  ],
  'education': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 199),
    PremiumTier(name: 'Professional', monthlyUsd: 599),
    PremiumTier(name: 'Business', monthlyUsd: 1999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 7499, enterprise: true),
  ],
  'trillionos-security': <PremiumTier>[
    PremiumTier(name: 'Starter', monthlyUsd: 299),
    PremiumTier(name: 'Professional', monthlyUsd: 999),
    PremiumTier(name: 'Business', monthlyUsd: 3999),
    PremiumTier(name: 'Enterprise', monthlyUsd: 14999, enterprise: true),
  ],
};

/// The tier called [name] for [slug], or null when either is unknown.
PremiumTier? premiumTier(String slug, String name) {
  final List<PremiumTier>? tiers = premiumPlans[slug];
  if (tiers == null) return null;
  for (final PremiumTier tier in tiers) {
    if (tier.name == name) return tier;
  }
  return null;
}
