import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/premium_pricing.dart';

/// The owner's schedule, written out once so a typo in the module fails here.
const Map<String, List<int>> _ownerSchedule = <String, List<int>>{
  'appforge': <int>[199, 599, 1499, 4999],
  'marketing': <int>[299, 899, 2499, 7499],
  'manager': <int>[249, 749, 1999, 5999],
  'testlab': <int>[499, 1499, 4999, 14999],
  'trillionengine': <int>[299, 999, 2999, 9999],
  'audit': <int>[499, 1999, 4999, 19999],
  'observability': <int>[299, 999, 2999, 9999],
  'education': <int>[199, 599, 1999, 7499],
  'trillionos-security': <int>[299, 999, 3999, 14999],
};

void main() {
  test('covers exactly the nine catalogue slugs', () {
    expect(premiumPlans.keys.toSet(), equals(_ownerSchedule.keys.toSet()));
    expect(premiumPlans.length, 9);
  });

  test('every product carries the four approved tiers in order', () {
    for (final String slug in _ownerSchedule.keys) {
      final List<PremiumTier> tiers = premiumPlans[slug]!;
      expect(tiers.map((PremiumTier t) => t.name).toList(),
          equals(premiumTierNames), reason: slug);
    }
  });

  test('prices match the owner schedule exactly', () {
    for (final MapEntry<String, List<int>> entry in _ownerSchedule.entries) {
      final List<PremiumTier> tiers = premiumPlans[entry.key]!;
      expect(tiers.map((PremiumTier t) => t.monthlyUsd).toList(),
          equals(entry.value), reason: entry.key);
    }
  });

  test('enterprise is a starting price and every other tier is fixed', () {
    for (final MapEntry<String, List<PremiumTier>> entry in premiumPlans.entries) {
      for (final PremiumTier tier in entry.value) {
        final bool isEnterprise = tier.name == 'Enterprise';
        expect(tier.enterprise, isEnterprise, reason: '${entry.key} ${tier.name}');
        expect(tier.price,
            isEnterprise ? 'From \$${tier.monthlyUsd}' : '\$${tier.monthlyUsd}',
            reason: '${entry.key} ${tier.name}');
      }
    }
  });

  test('no rejected low-cost tier survives', () {
    const Set<int> rejected = <int>{12, 15, 19, 39, 49, 79, 99, 109, 149, 169};
    for (final MapEntry<String, List<PremiumTier>> entry in premiumPlans.entries) {
      for (final PremiumTier tier in entry.value) {
        expect(rejected.contains(tier.monthlyUsd), isFalse,
            reason: '${entry.key} ${tier.name}');
      }
    }
  });

  test('no tier is free', () {
    for (final MapEntry<String, List<PremiumTier>> entry in premiumPlans.entries) {
      for (final PremiumTier tier in entry.value) {
        expect(tier.monthlyUsd, greaterThan(0), reason: '${entry.key} ${tier.name}');
      }
    }
  });

  test('prices rise from one tier to the next', () {
    for (final MapEntry<String, List<PremiumTier>> entry in premiumPlans.entries) {
      final List<PremiumTier> tiers = entry.value;
      for (int i = 1; i < tiers.length; i++) {
        expect(tiers[i].monthlyUsd, greaterThan(tiers[i - 1].monthlyUsd),
            reason: '${entry.key} ${tiers[i].name}');
      }
    }
  });

  test('the schedule stays behind the confirmation gate', () {
    expect(premiumPricingConfirmed, isFalse);
  });

  test('lookup returns the tier or null', () {
    expect(premiumTier('appforge', 'Business')?.monthlyUsd, 1499);
    expect(premiumTier('appforge', 'Growth'), isNull);
    expect(premiumTier('not-a-product', 'Starter'), isNull);
  });
}
