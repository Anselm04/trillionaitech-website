// Offline checks for the preview shell that ships with the Flutter web build.
//
// Every file is read relative to this test, so the assertions run against what
// is actually committed rather than against a copy of it. No network, no
// browser and no build are involved.
//
// Run: node --test platform/flagship/browser/preview.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

const html = read("../app/web/index.html");
const catalogue = JSON.parse(read("../catalogue.json"));
const subjectsFile = JSON.parse(read("../enquiry-subjects.json"));
const api = read("../server/api.ts");
const content = read("../app/lib/content.dart");

const subjects = subjectsFile.subjects;
const catalogueSlugs = catalogue.map((row) => row[0]);

// The body of a `const List<T> name = <T>[ ... ];` literal in content.dart.
function dartList(type, name, source) {
  const start = source.indexOf(`const List<${type}> ${name}`);
  assert.ok(start >= 0, `content.dart no longer declares ${name}`);
  const open = source.indexOf("[", start);
  const close = source.indexOf("\n];", open);
  assert.ok(open >= 0 && close > open, `${name} is not a closed list literal`);
  return source.slice(open, close);
}

const appStaticRoutes = [
  ...dartList("String", "appRoutes", content).matchAll(/'(\/[^']*)'/g),
].map((match) => match[1]);
const appProductSlugs = [
  ...dartList("Product", "products", content).matchAll(/slug:\s*'([a-z0-9-]+)'/g),
].map((match) => match[1]);
const appServiceSlugs = [
  ...dartList("Service", "services", content).matchAll(/slug:\s*'([a-z0-9-]+)'/g),
].map((match) => match[1]);

const appRoutes = new Set([
  ...appStaticRoutes,
  ...appProductSlugs.map((slug) => `/products/${slug}`),
  ...appServiceSlugs.map((slug) => `/services/${slug}`),
]);

// The redirect allowlist, parsed out of the server rather than restated here.
const redirects = (() => {
  const start = api.indexOf("const publicPages = new Set([");
  assert.ok(start >= 0, "api.ts no longer declares publicPages");
  const block = api.slice(start, api.indexOf("]);", start));
  const literals = [...block.matchAll(/'(\/[^']*)'/g)]
    .map((match) => match[1])
    .filter((path) => !path.endsWith("/"));
  const services = [
    ...(/\.\.\.\[([\s\S]*?)\]\s*\.map/.exec(block)?.[1] ?? "").matchAll(/'([a-z0-9-]+)'/g),
  ].map((match) => match[1]);
  return new Set([
    ...literals,
    ...(block.includes("'/products/' + p.slug")
      ? appProductSlugs.map((slug) => `/products/${slug}`)
      : []),
    ...services.map((slug) => `/services/${slug}`),
  ]);
})();

test("the shell declares New Zealand English", () => {
  assert.match(html, /<html lang="en-NZ">/);
});

test("the description is short, specific and makes no availability claim", () => {
  const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1];
  assert.ok(description, "index.html has no meta description");
  assert.ok(description.length >= 50, `description is only ${description.length} characters`);
  assert.ok(description.length <= 160, `description is ${description.length} characters, over 160`);
  assert.match(description, /New Zealand/);
  assert.match(description, /preview/i);
  assert.doesNotMatch(description, /https?:\/\//);
  assert.doesNotMatch(description, /\b(buy now|available now|for sale|free trial|sign up today)\b/i);
});

test("the preview stays out of search results", () => {
  assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
  // A canonical URL is deliberately not required. The build is noindex, and
  // asserting one would force a live domain into the shell before activation.
  assert.doesNotMatch(
    html,
    /rel="canonical"/,
    "a canonical URL belongs here only once the site is published and indexable",
  );
});

test("the Flutter bootstrap, base placeholder and brand are intact", () => {
  assert.match(html, /<base href="\$FLUTTER_BASE_HREF">/);
  assert.match(html, /<script src="flutter_bootstrap\.js" async><\/script>/);
  assert.match(html, /<title>TrillionAI Tech — New Zealand<\/title>/);
  assert.match(html, /background:#fbf6ec/);
  assert.match(html, /#edbc57/);
});

test("the shell fetches nothing from outside its own origin", () => {
  assert.doesNotMatch(html, /https?:\/\//, "an absolute URL would leave the origin");
  assert.doesNotMatch(html, /(?:src|href)="\/\//, "a protocol-relative URL would leave the origin");
  assert.doesNotMatch(html, /\b(gtag|googletagmanager|google-analytics|plausible|hotjar|segment)\b/i);
});

test("without JavaScript the visitor is told what this page is", () => {
  const fallback = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1];
  assert.ok(fallback, "index.html has no noscript fallback");
  assert.match(fallback, /<h1[^>]*>[^<]+<\/h1>/, "the fallback has no heading");
  assert.match(fallback, /JavaScript/i, "the fallback does not say JavaScript is required");
  assert.match(fallback, /preview/i, "the fallback does not say this is a preview");
  assert.match(
    fallback,
    /(purchase|checkout|bought|for sale)/i,
    "the fallback does not rule out purchases",
  );
  assert.match(fallback, /enquir/i, "the fallback does not say enquiries cannot be sent");
  assert.doesNotMatch(fallback, /<a\b/i, "the fallback links somewhere that cannot be verified");
  assert.doesNotMatch(fallback, /https?:\/\//);
});

test("the viewport allows pinch zoom", () => {
  const viewport = /<meta name="viewport" content="([^"]*)"/.exec(html)?.[1] ?? "";
  assert.doesNotMatch(viewport, /user-scalable\s*=\s*no/);
  assert.doesNotMatch(viewport, /maximum-scale\s*=\s*[0-4](\.\d+)?\b/);
});

test("the catalogue has the shape the app and the server both read", () => {
  assert.equal(catalogue.length, 9, "the catalogue must hold exactly nine products");
  assert.equal(new Set(catalogueSlugs).size, 9, "two products share a slug");
  for (const row of catalogue) {
    assert.equal(row.length, 4, `${row[0]} is not [slug, name, tagline, stage]`);
    const [slug, name, tagline, stage] = row;
    assert.match(slug, /^[a-z][a-z0-9-]+$/, `${slug} is not a URL slug`);
    assert.ok(name.length > 0 && tagline.length > 0, `${slug} has no name or tagline`);
    assert.ok(["planned", "in_development"].includes(stage), `${slug} claims the stage ${stage}`);
  }
});

test("no product claims to be released, priced or available", () => {
  assert.doesNotMatch(
    JSON.stringify(catalogue),
    /\b(released|available now|for sale|price|pricing|free trial)\b/i,
  );
});

test("the app publishes nine products and eight services", () => {
  assert.equal(appProductSlugs.length, 9, "content.dart no longer lists nine products");
  assert.equal(appServiceSlugs.length, 8, "content.dart no longer lists eight services");
  assert.deepEqual(
    [...appProductSlugs].sort(),
    [...catalogueSlugs].sort(),
    "the app and the catalogue disagree about which products exist",
  );
});

test("every route the app publishes is redirected, so a deep link cannot 404", () => {
  const missing = [...appRoutes].filter((route) => route !== "/" && !redirects.has(route));
  assert.deepEqual(missing, [], "these published routes would 404 on a direct hit");
});

test("the four original website links remain published even if navigation changes", () => {
  for (const route of ["/ai-and-automation", "/custom-development", "/security-and-trust", "/roadmap"]) {
    assert.ok(appStaticRoutes.includes(route), `missing website page ${route}`);
    assert.ok(redirects.has(route), `missing direct link ${route}`);
  }
});

test("the server redirects nothing the app does not publish", () => {
  const invented = [...redirects].filter((route) => !appRoutes.has(route));
  assert.deepEqual(invented, [], "api.ts redirects a path the app never renders");
});

test("every product and service can be enquired about", () => {
  assert.deepEqual(
    catalogueSlugs.filter((slug) => !subjects.includes(slug)),
    [],
    "an enquiry about these products would be refused",
  );
  assert.ok(subjects.includes("not-sure"), "a visitor cannot say they are not sure yet");
  const serviceIds = appServiceSlugs.map((slug) =>
    catalogueSlugs.includes(slug) ? "service-" + slug : slug);
  const intents = [...catalogueSlugs, ...serviceIds, "not-sure"];
  assert.equal(new Set(intents).size, intents.length, "two choices use one enquiry subject");
  assert.deepEqual([...subjects].sort(), intents.sort(), "enquiry subjects do not match route choices");
  assert.equal(new Set(subjects).size, subjects.length, "duplicate enquiry subject");
  for (const slug of subjects) assert.match(slug, /^[a-z][a-z0-9-]+$/);
});

test("the server refuses an unlisted subject and an overclaimed stage", () => {
  assert.match(api, /subjects\.has\(b\.product\)/, "the handler no longer checks the subject");
  assert.match(
    api,
    /\[['"]planned['"],\s*['"]in_development['"]\]/,
    "the stage allowlist has drifted",
  );
  assert.match(api, /checkout\s*:\s*false/, "the listing must not advertise checkout");
});
