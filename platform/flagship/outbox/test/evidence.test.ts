/**
 * Tests for the fail-closed qualification evidence verifier.
 *
 * Every fixture is synthetic: a fixed receipt UUID, a subject code, and
 * booleans. No email address, brief or real identifier appears anywhere, and
 * nothing here opens a socket — the verifier is pure.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  verifyQualificationEvidence,
  type EvidenceFailure,
  type ExpectedEnquiry,
  type QualificationEvidence,
} from "../src/evidence.ts";

const RECEIPT = "11111111-1111-4111-8111-111111111111";
const OTHER_RECEIPT = "22222222-2222-4222-8222-222222222222";

const EXPECTED: ExpectedEnquiry = {
  receipt: RECEIPT,
  subject: "appforge",
  replyConsent: true,
  marketingConsent: false,
};

function goodEvidence(): QualificationEvidence {
  return {
    isolated: true,
    automationsSuppressed: true,
    crmReadback: {
      source: "independent",
      records: [
        { id: "rec_1", receipt: RECEIPT, subject: "appforge", replyConsent: true, marketingConsent: false },
      ],
    },
    notificationInbox: {
      records: [
        { id: "ntf_1", receipt: RECEIPT, subject: "appforge", replyConsent: true, marketingConsent: false },
      ],
    },
    customerSends: [],
    marketingEnrolments: [],
    marketingMessages: [],
  };
}

/** A copy of the good evidence with one field replaced. */
function withEvidence(patch: Record<string, unknown>): unknown {
  return { ...goodEvidence(), ...patch };
}

function failuresOf(verdict: ReturnType<typeof verifyQualificationEvidence>): readonly EvidenceFailure[] {
  assert.equal(verdict.ok, false, "expected the evidence to be refused");
  return verdict.ok ? [] : verdict.failures;
}

function assertRefused(evidence: unknown, expected: EvidenceFailure): void {
  const failures = failuresOf(verifyQualificationEvidence(EXPECTED, evidence));
  assert.ok(
    failures.includes(expected),
    `expected failure ${expected}, got [${failures.join(", ")}]`,
  );
}

/* ------------------------------------------------------------- acceptance */

describe("accepted evidence", () => {
  it("accepts one record and one notification that match the expected enquiry", () => {
    const verdict = verifyQualificationEvidence(EXPECTED, goodEvidence());
    assert.deepEqual(verdict, {
      ok: true,
      receipt: RECEIPT,
      recordId: "rec_1",
      notificationId: "ntf_1",
    });
  });

  it("accepts an explicit marketing opt-in when that is what was expected", () => {
    const expected: ExpectedEnquiry = { ...EXPECTED, marketingConsent: true };
    const evidence = goodEvidence();
    const optedIn: QualificationEvidence = {
      ...evidence,
      crmReadback: {
        source: "independent",
        records: [
          { id: "rec_1", receipt: RECEIPT, subject: "appforge", replyConsent: true, marketingConsent: true },
        ],
      },
      notificationInbox: {
        records: [
          { id: "ntf_1", receipt: RECEIPT, subject: "appforge", replyConsent: true, marketingConsent: true },
        ],
      },
    };
    const verdict = verifyQualificationEvidence(expected, optedIn);
    assert.equal(verdict.ok, true);
  });

  it("accepts a marketing opt-out when that is what was expected", () => {
    const verdict = verifyQualificationEvidence(EXPECTED, goodEvidence());
    assert.equal(verdict.ok, true);
  });
});

/* ------------------------------------------------------------- expected */

describe("expected enquiry is validated first", () => {
  it("refuses a missing expected enquiry", () => {
    const verdict = verifyQualificationEvidence(undefined as unknown as ExpectedEnquiry, goodEvidence());
    assert.deepEqual(verdict, { ok: false, failures: ["expected_missing"] });
  });

  it("refuses a receipt that is not a UUID v4", () => {
    const verdict = verifyQualificationEvidence(
      { ...EXPECTED, receipt: "not-a-uuid" },
      goodEvidence(),
    );
    assert.deepEqual(verdict, { ok: false, failures: ["expected_receipt_invalid"] });
  });

  it("refuses a blank subject code", () => {
    const verdict = verifyQualificationEvidence({ ...EXPECTED, subject: "   " }, goodEvidence());
    assert.deepEqual(verdict, { ok: false, failures: ["expected_subject_invalid"] });
  });

  it("refuses an enquiry without reply permission", () => {
    const verdict = verifyQualificationEvidence(
      { ...EXPECTED, replyConsent: false },
      goodEvidence(),
    );
    assert.deepEqual(verdict, { ok: false, failures: ["expected_reply_not_allowed"] });
  });

  it("refuses a marketing answer that is not a boolean", () => {
    const verdict = verifyQualificationEvidence(
      { ...EXPECTED, marketingConsent: "no" as unknown as boolean },
      goodEvidence(),
    );
    assert.deepEqual(verdict, { ok: false, failures: ["expected_marketing_invalid"] });
  });
});

/* ------------------------------------------------------------- isolation */

describe("isolation and suppressed automations", () => {
  it("refuses missing evidence", () => {
    const verdict = verifyQualificationEvidence(EXPECTED, null);
    assert.deepEqual(verdict, { ok: false, failures: ["evidence_missing"] });
  });

  it("refuses evidence that does not confirm isolation", () => {
    assertRefused(withEvidence({ isolated: false }), "isolation_unconfirmed");
    assertRefused(withEvidence({ isolated: "true" }), "isolation_unconfirmed");
    assertRefused(withEvidence({ isolated: undefined }), "isolation_unconfirmed");
  });

  it("refuses evidence that does not confirm automations were suppressed", () => {
    assertRefused(withEvidence({ automationsSuppressed: false }), "automations_not_suppressed");
    assertRefused(withEvidence({ automationsSuppressed: 1 }), "automations_not_suppressed");
    assertRefused(withEvidence({ automationsSuppressed: undefined }), "automations_not_suppressed");
  });
});

/* ------------------------------------------------------------- CRM readback */

describe("independent CRM readback", () => {
  it("refuses a missing readback", () => {
    assertRefused(withEvidence({ crmReadback: undefined }), "crm_readback_missing");
    assertRefused(withEvidence({ crmReadback: null }), "crm_readback_missing");
  });

  it("refuses a readback that does not say it was independent", () => {
    const evidence = goodEvidence();
    assertRefused(
      { ...evidence, crmReadback: { ...evidence.crmReadback, source: "cached" } },
      "crm_readback_not_independent",
    );
    assertRefused(
      { ...evidence, crmReadback: { ...evidence.crmReadback, source: undefined } },
      "crm_readback_not_independent",
    );
  });

  it("refuses a readback with no records list", () => {
    const evidence = goodEvidence();
    assertRefused(
      { ...evidence, crmReadback: { source: "independent" } },
      "crm_records_missing",
    );
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: "none" } },
      "crm_records_missing",
    );
  });

  it("refuses a readback with no record", () => {
    const evidence = goodEvidence();
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [] } },
      "crm_record_missing",
    );
  });

  it("refuses a readback with more than one record", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [record, record] } },
      "crm_records_duplicated",
    );
  });

  it("refuses a record that is not an object", () => {
    const evidence = goodEvidence();
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: ["rec_1"] } },
      "crm_record_malformed",
    );
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [null] } },
      "crm_record_malformed",
    );
  });

  it("refuses a record with a blank identifier", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, id: "  " }] } },
      "crm_id_blank",
    );
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, id: 7 }] } },
      "crm_id_blank",
    );
  });

  it("refuses a record carrying another receipt", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, receipt: OTHER_RECEIPT }] } },
      "crm_receipt_mismatch",
    );
  });

  it("refuses a record carrying another subject code", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, subject: "not-sure" }] } },
      "crm_subject_mismatch",
    );
  });

  it("refuses a record without reply permission", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, replyConsent: false }] } },
      "crm_reply_not_allowed",
    );
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, replyConsent: "true" }] } },
      "crm_reply_not_allowed",
    );
  });

  it("refuses a record whose marketing answer differs from the expected one", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, marketingConsent: true }] } },
      "crm_marketing_mismatch",
    );
    assertRefused(
      { ...evidence, crmReadback: { source: "independent", records: [{ ...record, marketingConsent: "false" }] } },
      "crm_marketing_mismatch",
    );
  });
});

/* ------------------------------------------------------------- notifications */

describe("internal notification inbox", () => {
  it("refuses a missing inbox", () => {
    assertRefused(withEvidence({ notificationInbox: undefined }), "notification_inbox_missing");
    assertRefused(withEvidence({ notificationInbox: [] }), "notification_inbox_missing");
  });

  it("refuses an inbox with no records list", () => {
    assertRefused(withEvidence({ notificationInbox: {} }), "notification_records_missing");
  });

  it("refuses an inbox with no notification", () => {
    assertRefused(withEvidence({ notificationInbox: { records: [] } }), "notification_missing");
  });

  it("refuses an inbox with more than one notification", () => {
    const evidence = goodEvidence();
    const record = evidence.notificationInbox.records[0];
    assertRefused(
      { ...evidence, notificationInbox: { records: [record, record] } },
      "notifications_duplicated",
    );
  });

  it("refuses a notification that is not an object", () => {
    assertRefused(
      withEvidence({ notificationInbox: { records: ["ntf_1"] } }),
      "notification_malformed",
    );
  });

  it("refuses a notification with a blank identifier", () => {
    const evidence = goodEvidence();
    const record = evidence.notificationInbox.records[0];
    assertRefused(
      { ...evidence, notificationInbox: { records: [{ ...record, id: "" }] } },
      "notification_id_blank",
    );
  });

  it("refuses a notification carrying another receipt", () => {
    const evidence = goodEvidence();
    const record = evidence.notificationInbox.records[0];
    assertRefused(
      { ...evidence, notificationInbox: { records: [{ ...record, receipt: OTHER_RECEIPT }] } },
      "notification_receipt_mismatch",
    );
  });

  it("refuses a notification carrying another subject code", () => {
    const evidence = goodEvidence();
    const record = evidence.notificationInbox.records[0];
    assertRefused(
      { ...evidence, notificationInbox: { records: [{ ...record, subject: "service-marketing" }] } },
      "notification_subject_mismatch",
    );
  });

  it("refuses a notification without reply permission", () => {
    const evidence = goodEvidence();
    const record = evidence.notificationInbox.records[0];
    assertRefused(
      { ...evidence, notificationInbox: { records: [{ ...record, replyConsent: false }] } },
      "notification_reply_not_allowed",
    );
  });

  it("refuses a notification whose marketing answer differs from the expected one", () => {
    const evidence = goodEvidence();
    const record = evidence.notificationInbox.records[0];
    assertRefused(
      { ...evidence, notificationInbox: { records: [{ ...record, marketingConsent: true }] } },
      "notification_marketing_mismatch",
    );
  });
});

/* ------------------------------------------------------------- side effects */

describe("nothing reached the customer or marketing", () => {
  it("refuses a customer send", () => {
    assertRefused(withEvidence({ customerSends: [{ to: "customer" }] }), "customer_sends_present");
  });

  it("refuses a missing customer-send list", () => {
    assertRefused(withEvidence({ customerSends: undefined }), "customer_sends_missing");
  });

  it("refuses a marketing enrolment", () => {
    assertRefused(
      withEvidence({ marketingEnrolments: [{ list: "newsletter" }] }),
      "marketing_enrolments_present",
    );
    assertRefused(withEvidence({ marketingEnrolments: undefined }), "marketing_enrolments_missing");
  });

  it("refuses a marketing message", () => {
    assertRefused(
      withEvidence({ marketingMessages: [{ channel: "email" }] }),
      "marketing_messages_present",
    );
    assertRefused(withEvidence({ marketingMessages: undefined }), "marketing_messages_missing");
  });
});

/* ------------------------------------------------------------- combinations */

describe("several failures are reported together", () => {
  it("reports every failure in one verdict", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    const verdict = verifyQualificationEvidence(EXPECTED, {
      ...evidence,
      isolated: false,
      crmReadback: { source: "independent", records: [{ ...record, receipt: OTHER_RECEIPT }] },
      customerSends: [{ to: "customer" }],
    });
    const failures = failuresOf(verdict);
    assert.ok(failures.includes("isolation_unconfirmed"));
    assert.ok(failures.includes("crm_receipt_mismatch"));
    assert.ok(failures.includes("customer_sends_present"));
  });

  it("never echoes visitor data in a failure verdict", () => {
    const evidence = goodEvidence();
    const record = evidence.crmReadback.records[0];
    const verdict = verifyQualificationEvidence(EXPECTED, {
      ...evidence,
      crmReadback: {
        source: "independent",
        records: [{ ...record, receipt: OTHER_RECEIPT, email: "qa@example.invalid" }],
      },
    });
    const serialised = JSON.stringify(verdict);
    assert.ok(!serialised.includes("example.invalid"));
    assert.ok(!serialised.includes("qa@"));
  });
});
