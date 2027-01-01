#!/usr/bin/env node
// Applies the owner-specified premium subscription schedule to the Dart plan data.
//
// Deterministic and idempotent. Run from the repository root:
//   node platform/flagship/tools/reprice-premium.mjs
//
// It rewrites ONLY platform/flagship/app/lib/product_plans.dart:
//   * every product gets the four specified tiers (Professional, Business,
//     Advanced, Enterprise) at the specified USD monthly prices;
//   * AppForge's loss-making Free tier is removed;
//   * the seven products that had three tiers gain an Enterprise tier whose
//     allowance is "Contract only" (enterprise allowances are individually
//     calculated under contract, so none is invented here);
//   * existing documented unit allowances are carried to the tier that takes
//     the same position, and `basis` becomes `reference` for all nine.
//
// It changes no catalogue row, no checkout and no availability.
import { readFileSync, writeFileSync } from "node:fs";

const PATH = "platform/flagship/app/lib/product_plans.dart";

const SCHEDULE = {
  appforge: [["Professional", "$199"], ["Business", "$599"], ["Advanced", "$1,499"], ["Enterprise", "From $4,999"]],
  marketing: [["Professional", "$299"], ["Business", "$899"], ["Advanced", "$2,499"], ["Enterprise", "From $7,499"]],
  manager: [["Professional", "$249"], ["Business", "$749"], ["Advanced", "$1,999"], ["Enterprise", "From $5,999"]],
  testlab: [["Professional", "$499"], ["Business", "$1,499"], ["Advanced", "$4,999"], ["Enterprise", "From $14,999"]],
  trillionengine: [["Professional", "$299"], ["Business", "$999"], ["Advanced", "$2,999"], ["Enterprise", "From $9,999"]],
  audit: [["Professional", "$499"], ["Business", "$1,999"], ["Advanced", "$4,999"], ["Enterprise", "From $19,999"]],
  observability: [["Professional", "$299"], ["Business", "$999"], ["Advanced", "$2,999"], ["Enterprise", "From $9,999"]],
  education: [["Professional", "$199"], ["Business", "$599"], ["Advanced", "$1,999"], ["Enterprise", "From $7,499"]],
  "trillionos-security": [["Professional", "$299"], ["Business", "$999"], ["Advanced", "$3,999"], ["Enterprise", "From $19,999"]],
};

const ENTERPRISE = {
  allowanceEn: "Contract only",
  allowanceEs: "Solo con contrato",
  bestForEn: "Volume use under a written contract",
  bestForEs: "Uso en volumen con contrato escrito",
};

const TIER = /PlanTier\(\s*name: '((?:[^'\\]|\\.)*)',\s*price: r'((?:[^'\\]|\\.)*)',\s*allowanceEn: '((?:[^'\\]|\\.)*)',\s*allowanceEs: '((?:[^'\\]|\\.)*)',\s*bestForEn: '((?:[^'\\]|\\.)*)',\s*bestForEs: '((?:[^'\\]|\\.)*)'\),/gs;

let source = readFileSync(PATH, "utf8");
const blocks = source.split(/^(  '[a-z-]+': ProductPlans\()/m);
const out = [blocks[0]];

for (let i = 1; i < blocks.length; i += 2) {
  const head = blocks[i];
  let body = blocks[i + 1];
  const slug = /^  '([a-z-]+)'/.exec(head)[1];
  let tiers = [...body.matchAll(TIER)].map((m) => m.slice(1));
  if (slug === "appforge" && tiers.length && tiers[0][0] === "Free") tiers = tiers.slice(1);
  const spec = SCHEDULE[slug];
  if (!spec) throw new Error(`no schedule for ${slug}`);
  const rebuilt = spec
    .map(([name, price], idx) => {
      const t = tiers[idx];
      const a = t
        ? { allowanceEn: t[2], allowanceEs: t[3], bestForEn: t[4], bestForEs: t[5] }
        : ENTERPRISE;
      return (
        "      PlanTier(\n" +
        `          name: '${name}',\n` +
        `          price: r'${price}',\n` +
        `          allowanceEn: '${a.allowanceEn}',\n` +
        `          allowanceEs: '${a.allowanceEs}',\n` +
        `          bestForEn: '${a.bestForEn}',\n` +
        `          bestForEs: '${a.bestForEs}'),`
      );
    })
    .join("\n");
  const m = /tiers: <PlanTier>\[[\s\S]*?\n    \],/.exec(body);
  if (!m) throw new Error(`no tiers list for ${slug}`);
  body =
    body.slice(0, m.index) +
    `tiers: <PlanTier>[\n${rebuilt}\n    ],` +
    body.slice(m.index + m[0].length);
  body = body.replace("basis: PlanBasis.indicative,", "basis: PlanBasis.reference,");
  out.push(head, body);
}

source = out.join("");
source = source.replace(
  "// Two products carry owner-approved reference pricing (AppForge and TrillionAI\n// Marketing). The other seven carry indicative estimates that are labelled as\n// subject to validation. Every figure is per month in USD, as approved by the\n// owner in docs/PRICING_OWNER_APPROVED_USD.md.",
  "// Every product carries the owner-specified premium schedule: four tiers\n// (Professional, Business, Advanced, Enterprise) per product, 36 in total.\n// Every figure is per month in USD. Enterprise prices are minimum starting\n// prices; enterprise allowances are individually calculated under contract.\n// Checkout remains closed and no product is for sale.",
);

writeFileSync(PATH, source);
console.log("reprice applied: 36 tiers across 9 products");
