import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const script = fileURLToPath(new URL("../src/check-run.ts", import.meta.url));
function sample(n: number, marketingConsent: boolean) {
  const expected = {
    receipt: "b0123456-aa11-4000-8111-" + String(n).padStart(12, "0"),
    subject: "service-marketing", replyConsent: true, marketingConsent,
  };
  return {
    expected,
    evidence: {
      isolated: true, automationsSuppressed: true,
      crmReadback: { source: "independent", records: [{ ...expected, id: "record-" + n }] },
      notificationInbox: { records: [{ ...expected, id: "message-" + n }] },
      customerSends: [], marketingEnrolments: [], marketingMessages: [],
    },
  };
}

function run(input: string, expectedCode: number, reason: RegExp) {
  const result = spawnSync(process.execPath, [script], {
    input, encoding: "utf8", timeout: 10000,
  });
  assert.equal(result.status, expectedCode);
  assert.match(result.stdout + result.stderr, reason);
  assert.doesNotMatch(result.stdout + result.stderr, /b0123456|message-|record-|@example|sensitive/);
}

test("check both isolated consent results with no identifying output", () => {
  run(JSON.stringify([sample(1, true), sample(2, false)]), 0, /independent review/);
});

test("refuse conflicting unnormalised consent fields and unusable IDs", () => {
  const check = (mutate: (row: ReturnType<typeof sample>) => void, reason: RegExp) => {
    const row = sample(1, false);
    mutate(row);
    run(JSON.stringify([row, sample(2, true)]), 1, reason);
  };
  check(row => Object.assign(row.expected, { reply_consent: "no" }), /expected_reply_not_allowed/);
  check(row => Object.assign(row.evidence.crmReadback.records[0]!, { marketing_consent: "yes" }),
    /crm_marketing_mismatch/);
  check(row => Object.assign(row.evidence.notificationInbox.records[0]!, { reply_consent: "no" }),
    /notification_reply_not_allowed/);
  check(row => { row.evidence.crmReadback.records[0]!.id = "\u0000"; }, /crm_id_blank/);
  check(row => { row.evidence.notificationInbox.records[0]!.id = "\uD800"; }, /notification_id_blank/);
});

test("reject repeated keys at every evidence level before a later value can hide a failure", () => {
  const valid = JSON.stringify([sample(1, true), sample(2, false)]);
  for (const [key, hidden] of [
    ['"isolated":true', '"isolated":false,'],
    ['"automationsSuppressed":true', '"automationsSuppressed":false,'],
    ['"customerSends":[]', '"customerSends":["sensitive@example.invalid"],'],
    ['"marketingMessages":[]', '"marketingMessages":[1],'],
    ['"records":[', '"records":[],'],
    ['"marketingConsent":true', '"marketing\\u0043onsent":false,'],
    ['"id":"message-1"', '"\\u0069d":"sensitive",'],
    ['"notificationInbox":', '"notificationInbox":{"records":[]},'],
  ] as const) {
    const ambiguous = valid.replace(key, hidden + key);
    assert.notEqual(ambiguous, valid);
    assert.deepEqual(JSON.parse(ambiguous), JSON.parse(valid));
    run(ambiguous, 1, /invalid_input/);
  }
});

test("reject missing, duplicated, malformed and oversize evidence without echoing data", () => {
  run("[sensitive@example.invalid", 1, /invalid_input/);
  run(" ".repeat(65537), 1, /input_too_large/);
  run(JSON.stringify([sample(2, false)]), 1, /two_cases_required/);
  run(JSON.stringify([sample(1, true), sample(1, false)]), 1, /reused_identifier/);
  run(JSON.stringify([sample(1, true), sample(2, true)]), 1, /both_consent_choices_required/);
  const second = sample(2, false);
  second.evidence.notificationInbox.records[0]!.id = "message-1";
  run(JSON.stringify([sample(1, true), second]), 1, /reused_identifier/);
  second.evidence.notificationInbox.records.length = 0;
  run(JSON.stringify([sample(1, true), second]), 1, /notification_missing/);
  second.expected.subject = "unregistered";
  run(JSON.stringify([sample(1, true), second]), 1, /invalid_subject/);
});
