import { readFileSync } from "node:fs";
import type { CrmContact, CrmGateway } from "./crm.ts";
import { parseUniqueJson } from "./unique-json.ts";

// A separate record per receipt is essential. Upserting by contact email
// would overwrite the previous brief when the same person asks again.
const subjects: ReadonlySet<string> = new Set(
  JSON.parse(readFileSync(new URL("../../enquiry-subjects.json", import.meta.url), "utf8")).subjects,
);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type HighLevelOptions = Readonly<{
  locationId: string;
  schemaKey: string;
  token: string;
  uniqueReceiptConfirmed: boolean;
  automationsSuppressed: boolean;
  transport: (request: Request) => Promise<Response>;
}>;

function valid(contact: CrmContact): boolean {
  return contact.replyConsent === true && typeof contact.marketingConsent === "boolean" &&
    typeof contact.receipt === "string" && uuid.test(contact.receipt) &&
    subjects.has(contact.product) && typeof contact.email === "string" &&
    contact.email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.email) &&
    !/[\p{Cc}\p{Cs}]/u.test(contact.email) &&
    typeof contact.brief === "string" && contact.brief.length <= 2000 &&
    [...contact.brief.trim()].length >= 10 &&
    !/[\p{Cc}\p{Cs}]/u.test(contact.brief.replace(/[\r\n\t]/g, " "));
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Bound the decoded body too, including chunked or compressed responses. */
async function readRecord(response: Response, locationId: string, schemaKey: string): Promise<Record<string, unknown>> {
  if (response.status !== 200 || response.redirected || !response.body ||
      response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    await response.body?.cancel();
    throw new Error("unconfirmed");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 65536) {
        await reader.cancel();
        throw new Error("oversize");
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = parseUniqueJson(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  if (!object(body) || !object(body.record)) throw new Error("unconfirmed");
  // An echoed record cannot override a failure or a different destination.
  for (const part of [body, body.record]) {
    if (("success" in part && part.success !== true) ||
        part.error != null ||
        (part.errors != null && (!Array.isArray(part.errors) || part.errors.length !== 0)) ||
        ("locationId" in part && part.locationId !== locationId) ||
        ("schemaKey" in part && part.schemaKey !== schemaKey)) {
      throw new Error("unconfirmed");
    }
  }
  return body.record;
}

/**
 * Explicit opt-in only. No transport, account, token or automatic invocation
 * is provided by the website. Use a dedicated isolated location and a unique
 * text field named receipt. See the outbox README for qualification gates.
 */
export function createHighLevelGateway(options: HighLevelOptions): CrmGateway {
  const { locationId, schemaKey, token, transport } = options;
  if (options.uniqueReceiptConfirmed !== true || options.automationsSuppressed !== true ||
      typeof transport !== "function" ||
      typeof locationId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(locationId) ||
      typeof schemaKey !== "string" || !/^custom_objects\.[a-z][a-z0-9_]{0,99}$/.test(schemaKey) ||
      typeof token !== "string" || !/^[!-~]+$/.test(token)) {
    throw new Error("highlevel_configuration_invalid");
  }
  const url = "https://services.leadconnectorhq.com/objects/" + schemaKey + "/records/upsert";
  return {
    async upsertContact(contact) {
      if (!valid(contact)) throw new Error("highlevel_enquiry_invalid");
      const properties = {
        receipt: contact.receipt,
        subject: contact.product,
        email: contact.email,
        brief: contact.brief,
        reply_consent: "yes",
        marketing_consent: contact.marketingConsent ? "yes" : "no",
      };
      try {
        const request = new Request(url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          headers: {
            Authorization: "Bearer " + token,
            Version: "2023-02-21",
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ locationId, properties }),
        });
        const record = await readRecord(await transport(request), locationId, schemaKey);
        const echo = record.properties;
        if (typeof record.id !== "string" || record.id.trim() === "" ||
            /[\p{Cc}\p{Cf}\p{Cs}]/u.test(record.id) ||
            !object(echo) || "replyConsent" in echo || "marketingConsent" in echo ||
            Object.entries(properties).some(([key, value]) => echo[key] !== value)) {
          throw new Error("unconfirmed");
        }
        return { recordId: record.id, receipt: properties.receipt };
      } catch {
        // Never attach transport errors or response data to the public error.
        throw new Error("highlevel_delivery_unconfirmed");
      }
    },
  };
}
