# Proposed premium subscription schedule (USD per month)

**Status: PROPOSED. Not displayed, not charged, not wired.**

The owner's directive states that these prices require owner confirmation before
implementation. Until that confirmation is recorded, `premiumPricingConfirmed`
in `platform/flagship/app/lib/premium_pricing.dart` stays `false`, the live site
keeps the figures in `product_plans.dart`, and no Stripe price is created or
changed.

All amounts are USD per month, excluding applicable taxes. Enterprise is a
minimum starting price under a written contract, not an unrestricted
fixed-price contract. No tier is free and no tier is unlimited.

| Product | Starter | Professional | Business | Enterprise |
| --- | --- | --- | --- | --- |
| AppForge | $199 | $599 | $1,499 | From $4,999 |
| TrillionAI Marketing | $299 | $899 | $2,499 | From $7,499 |
| TrillionAI Manager | $249 | $749 | $1,999 | From $5,999 |
| TrillionAI TestLab | $499 | $1,499 | $4,999 | From $14,999 |
| TrillionEngine | $299 | $999 | $2,999 | From $9,999 |
| TrillionAI Audit | $499 | $1,999 | $4,999 | From $19,999 |
| TrillionAI Observability | $299 | $999 | $2,999 | From $9,999 |
| TrillionAI Education | $199 | $599 | $1,999 | From $7,499 |
| TrillionOS-Security | $299 | $999 | $3,999 | From $14,999 |

## What the live site shows today (main `3838558b`)

`product_plans.dart` still carries the earlier schedule: AppForge
Free/Starter/Builder/Studio/Enterprise at $0/$79/$199/$499/From $2,499,
Marketing $149/$399/$999/$2,499, and the seven indicative estimates from $12
to $599. Those figures are untouched by this branch.

## Open questions that block wiring

1. **Tier names.** The directive's table names every product's four tiers
   Starter / Professional / Business / Enterprise. The live site uses
   product-specific names (AppForge Builder and Studio, Marketing Growth and
   Agency, TestLab Team and Scale, TrillionEngine Creator/Team/Studio, Audit
   and Observability Growth, Education Learner/Pro/Classroom,
   TrillionOS-Security Personal/Team). Confirm the rename.
2. **TrillionOS-Security Enterprise.** This table says From $14,999; the
   earlier directive said From $19,999. This branch uses $14,999.
3. **AppForge Free tier.** The live site has a $0 tier. The new schedule has
   none. Confirm it is withdrawn.
4. **Allowances.** The directive supplies prices only. The included build
   credits, token maximums, users, hosts, devices and minutes in
   `product_plans.dart` are unchanged and have not been re-derived against the
   new prices or the 75-80% gross-margin target.
5. **Stripe.** No Stripe price exists for these amounts. `plan_payment.dart`
   still maps the old tier names to the old prices.

## What wiring will touch once confirmed

- `platform/flagship/app/lib/product_plans.dart` - tier names, prices, notes.
- `platform/flagship/app/lib/plan_payment.dart` - the cents map and Stripe IDs.
- `platform/flagship/app/test/product_plans_test.dart` and
  `plan_payment_test.dart` - the assertions that pin the old figures.
- `platform/flagship/server/consultant.ts` - the pricing replies in EN and ES.
- Stripe: replacement recurring prices on the existing account, then checkout.
