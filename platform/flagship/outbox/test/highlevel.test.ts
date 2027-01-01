import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it, type TestContext } from "node:test";
import { inspect } from "node:util";
import type { CrmContact } from "../src/crm.ts";
import { createHighLevelGateway } from "../src/highlevel.ts";

const config = {
  locationId: "testlocation",
  token: "fictional-token",
  schemaKey: "custom_objects.website_enquiries",
  uniqueReceiptConfirmed: true,
  automationsSuppressed: true,
} as const;

const contact: CrmContact = {
  receipt: "550e8400-e29b-41d4-a716-446655440000",
  product: "service-marketing",
  email: "fictional@example.invalid",
  brief: "Fictional bakery project.\nUn catálogo bilingüe.",
  replyConsent: true,
  marketingConsent: false,
};

function properties(c: CrmContact) {
  return {
    receipt: c.receipt, subject: c.product, email: c.email, brief: c.brief,
    reply_consent: "yes", marketing_consent: c.marketingConsent ? "yes" : "no",
  };
}

// Even a regression that bypasses the injected transport must stay offline.
function offline(t: TestContext) {
  let requests = 0, logs = 0;
  t.mock.method(globalThis, "fetch", async () => {
    requests++;
    throw new Error("Unexpected network request");
  });
  for (const method of ["debug", "info", "log", "warn", "error"] as const) {
    t.mock.method(console, method, () => { logs++; });
  }
  t.after(() => {
    assert.equal(requests, 0, "the gateway bypassed its transport");
    assert.equal(logs, 0, "the gateway wrote to the console");
  });
}

function privateError(error: unknown): boolean {
  assert.ok(error instanceof Error);
  const details = inspect(error, { showHidden: true, depth: null });
  for (const value of [config.token, contact.email, "Fictional bakery", "private-provider-detail"]) {
    assert.equal(details.includes(value), false, "error exposed private data");
  }
  return true;
}

it("refuses ambiguous provider acknowledgements even if the last occurrence matches", async t => {
  offline(t);
  const input = { ...contact, brief: 'Example with "key": "value", a slash \\ and a colon: café.' };
  const valid = JSON.stringify({ record: { id: "r001", properties: properties(input) } });
  const make = (body: string) => createHighLevelGateway({
    ...config, transport: async () => new Response(body, { headers: { "Content-Type": "application/json" } }),
  });
  assert.deepEqual(await make(valid).upsertContact(input), { recordId: "r001", receipt: input.receipt });
  for (const [key, hidden] of [
    ['"record":', '"record":null,'],
    ['"properties":', '"properties":{"brief":"private-provider-detail"},'],
    ['"id":', '"\\u0069d":"private-provider-detail",'],
    ['"marketing_consent":', '"marketing_consent":"yes",'],
    ['"reply_consent":', '"reply\\u005fconsent":"no",'],
    ['"receipt":', '"receipt":"other",'],
  ] as const) {
    const ambiguous = valid.replace(key, hidden + key);
    assert.notEqual(ambiguous, valid);
    assert.deepEqual(JSON.parse(ambiguous), JSON.parse(valid));
    await assert.rejects(make(ambiguous).upsertContact(input), privateError);
  }
});

it("upserts every website subject with distinct reply and marketing consent", async t => {
  offline(t);
  const file = new URL("../../enquiry-subjects.json", import.meta.url);
  const { subjects }: { subjects: string[] } = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(subjects.length, 18);
  assert.equal(new Set(subjects).size, 18);
  const requests: Request[] = [];
  const gateway = createHighLevelGateway({
    ...config,
    transport: async (request: Request) => {
      requests.push(request);
      const body = await request.clone().json() as { properties: unknown };
      return Response.json({ record: { id: "r001", properties: body.properties } });
    },
  });
  for (const product of subjects) {
    for (const marketingConsent of [false, true]) {
      const input = { ...contact, product, marketingConsent };
      const ack = await gateway.upsertContact(input);
      assert.deepEqual(ack, { recordId: "r001", receipt: input.receipt });
      assert.equal(requests.length, 1);
      const request = requests.pop()!;
      assert.equal(request.method, "POST");
      assert.equal(request.url, "https://services.leadconnectorhq.com/objects/custom_objects.website_enquiries/records/upsert");
      assert.equal(request.redirect, "error");
      assert.equal(request.headers.get("authorization"), "Bearer fictional-token");
      assert.equal(request.headers.get("version"), "2023-02-21");
      assert.match(request.headers.get("content-type") ?? "", /^application\/json(?:;|$)/i);
      assert.deepEqual(await request.json(), {
        locationId: config.locationId, properties: properties(input),
      });
    }
  }
});

it("requires explicit configuration and rejects invalid enquiries before transport", async t => {
  offline(t);
  let calls = 0;
  const options = { ...config, transport: async (_request: Request) => {
    calls++;
    throw new Error("unexpected transport");
  } };
  for (const key of Object.keys(options)) {
    const incomplete: Record<string, unknown> = { ...options };
    delete incomplete[key];
    assert.throws(() => createHighLevelGateway(incomplete as unknown as typeof options), privateError, key);
  }
  for (const invalid of [
    { uniqueReceiptConfirmed: false }, { automationsSuppressed: false },
    { schemaKey: "custom_objects.website_enquiries/other" }, { locationId: " " }, { token: "" },
  ]) {
    assert.throws(() => createHighLevelGateway({ ...options, ...invalid }), privateError);
  }
  const gateway = createHighLevelGateway(options);
  for (const invalid of [
    { replyConsent: false, marketingConsent: true }, { replyConsent: "yes" },
    { marketingConsent: "no" }, { product: "unknown-service" },
  ]) {
    await assert.rejects(async () => gateway.upsertContact({ ...contact, ...invalid } as CrmContact), privateError);
  }
  assert.equal(calls, 0);
});

it("requires a complete matching record and keeps transport and provider errors private", async t => {
  offline(t);
  const fields = properties(contact);
  const record = { id: "r001", properties: fields };
  const secret = [config.token, contact.email, contact.brief, "private-provider-detail"].join(" ");
  const mismatches = {
    receipt: "660e8400-e29b-41d4-a716-446655440000",
    subject: "marketing", email: "another@example.invalid", brief: "A different fictional brief.",
    reply_consent: "no", marketing_consent: "yes",
  };
  const followed = Response.json({ record });
  Object.defineProperty(followed, "redirected", { value: true });
  const responses = [
    Response.json({ record, success: false }),
    Response.json({ record, error: "private-provider-detail" }),
    Response.json({ record, errors: ["private-provider-detail"] }),
    Response.json({ record, locationId: "otherlocation" }),
    Response.json({ record, schemaKey: "custom_objects.other" }),
    Response.json({ record: { ...record, properties: { ...fields, marketingConsent: true } } }),
    Response.json({ record: { ...record, properties: { ...fields, replyConsent: false } } }),
    Response.json({ record: { ...record, id: "\u0000" } }),
    Response.json({ record: { ...record, id: "\uD800" } }),
    new Response(null, { status: 204 }),
    new Response(secret, { headers: { "Content-Type": "application/json" } }),
    new Response(JSON.stringify({ record }), { headers: { "Content-Type": "text/plain" } }),
    new Response(secret, { status: 500 }),
    Response.json({ record }, { status: 202 }),
    Response.json({ record }, { status: 302, headers: { Location: "https://example.invalid/" } }),
    followed,
    Response.json({ record, padding: "x".repeat(65_536) }),
    Response.json({ record: { ...record, locationId: "otherlocation" } }),
    Response.json({ record: { ...record, schemaKey: "custom_objects.other" } }),
    Response.json(null), Response.json({}), Response.json({ record: { id: "r001" } }),
    ...[undefined, null, 1, "", "   "].map(id => Response.json({ record: { ...record, id } })),
    ...Object.entries(mismatches).flatMap(([key, different]) => [undefined, different].map(value =>
      Response.json({ record: { ...record, properties: { ...fields, [key]: value } } }))),
  ];
  for (const response of [...responses, null]) {
    let calls = 0;
    const gateway = createHighLevelGateway({ ...config, transport: async () => {
      calls++;
      if (!response) throw new Error(secret);
      return response;
    } });
    await assert.rejects(gateway.upsertContact(contact), privateError);
    assert.equal(calls, 1);
  }
});
