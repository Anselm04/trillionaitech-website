/**
 * Offline review of sanitized test exports. This cannot authenticate an export
 * or substitute for independently observing the approved HighLevel location.
 * Stdin only. Never print a receipt, record identifier or input data.
 */
import { readFileSync } from "node:fs";
import { verifyQualificationEvidence } from "./evidence.ts";
import { parseUniqueJson } from "./unique-json.ts";

const allowed: ReadonlySet<string> = new Set(
  JSON.parse(readFileSync(new URL("../../enquiry-subjects.json", import.meta.url), "utf8")).subjects,
);

async function check(): Promise<string> {
  const input: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 65536) return "input_too_large";
    input.push(chunk);
  }
  const data = parseUniqueJson(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(input)));
  if (!Array.isArray(data) || data.length !== 2) return "two_cases_required";
  const receipts = new Set<string>();
  const records = new Set<string>();
  const notifications = new Set<string>();
  const consents = new Set<boolean>();

  for (const item of data) {
    const expected = item?.expected;
    if (!allowed.has(expected?.subject)) return "invalid_subject";
    const result = verifyQualificationEvidence(expected, item?.evidence);
    if (!result.ok) return result.failures.join(",");
    receipts.add(result.receipt.toLowerCase());
    records.add(result.recordId.trim());
    notifications.add(result.notificationId.trim());
    consents.add(expected.marketingConsent);
  }
  if (receipts.size !== 2 || records.size !== 2 || notifications.size !== 2) {
    return "reused_identifier";
  }
  if (consents.size !== 2) return "both_consent_choices_required";
  return "";
}

const failure = await check().catch(() => "invalid_input");
if (failure) {
  console.error("Evidence refused", failure);
  process.exitCode = 1;
} else {
  console.log("Two consistent test exports. Location, source and inbox authenticity require independent review.");
}
