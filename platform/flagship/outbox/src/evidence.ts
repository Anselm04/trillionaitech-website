/**
 * Fail-closed verification of a synthetic qualification run.
 *
 * A qualification run writes one fictional enquiry to an isolated destination
 * with automations suppressed, then proves what happened by reading the CRM
 * back independently and reading the internal notification inbox. This module
 * turns that evidence into a verdict.
 *
 * It is pure: no clock, no randomness, no network, no filesystem. It never
 * reads, returns or logs an email address or a brief — every failure is a
 * fixed code — so a verdict can be attached to a report without carrying
 * visitor data.
 *
 * Fail-closed means every requirement must be positively evidenced. A missing
 * field, a wrong type, an unread inbox or an unexpected extra record is a
 * failure, never a pass by default.
 */

/** The same UUID v4 shape the intake and the gated adapter accept. */
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The single fictional enquiry the qualification run was expected to record. */
export type ExpectedEnquiry = {
  /** The one receipt UUID the run was given. */
  readonly receipt: string;
  /** The subject code the run was given, e.g. `appforge`. */
  readonly subject: string;
  /**
   * Permission to reply to this enquiry. A qualification run is a
   * reply-permitted enquiry, so this must be `true`.
   */
  readonly replyConsent: boolean;
  /** The optional marketing opt-in the run was given. */
  readonly marketingConsent: boolean;
};

/** One record as an independent readback of the CRM returned it. */
export type CrmReadbackRecord = {
  readonly id: string;
  readonly receipt: string;
  readonly subject: string;
  readonly replyConsent: boolean;
  readonly marketingConsent: boolean;
};

/** One record as the internal notification inbox holds it. */
export type NotificationRecord = {
  readonly id: string;
  readonly receipt: string;
  readonly subject: string;
  readonly replyConsent: boolean;
  readonly marketingConsent: boolean;
};

/** Everything a qualification run must show, in one object. */
export type QualificationEvidence = {
  /** The run used a destination isolated from real customers. */
  readonly isolated: true;
  /** Automations on that destination were suppressed for the run. */
  readonly automationsSuppressed: true;
  /** What an independent read of the CRM returned afterwards. */
  readonly crmReadback: {
    readonly source: "independent";
    readonly records: readonly CrmReadbackRecord[];
  };
  /** What the internal notification inbox holds afterwards. */
  readonly notificationInbox: {
    readonly records: readonly NotificationRecord[];
  };
  /** Anything sent to the customer. Must be empty. */
  readonly customerSends: readonly unknown[];
  /** Any marketing enrolment created. Must be empty. */
  readonly marketingEnrolments: readonly unknown[];
  /** Any marketing message sent. Must be empty. */
  readonly marketingMessages: readonly unknown[];
};

/** Every reason a run can be refused. Codes only — never visitor data. */
export type EvidenceFailure =
  | "expected_missing"
  | "expected_receipt_invalid"
  | "expected_subject_invalid"
  | "expected_reply_not_allowed"
  | "expected_marketing_invalid"
  | "evidence_missing"
  | "isolation_unconfirmed"
  | "automations_not_suppressed"
  | "crm_readback_missing"
  | "crm_readback_not_independent"
  | "crm_records_missing"
  | "crm_record_missing"
  | "crm_records_duplicated"
  | "crm_record_malformed"
  | "crm_id_blank"
  | "crm_receipt_mismatch"
  | "crm_subject_mismatch"
  | "crm_reply_not_allowed"
  | "crm_marketing_mismatch"
  | "notification_inbox_missing"
  | "notification_records_missing"
  | "notification_missing"
  | "notifications_duplicated"
  | "notification_malformed"
  | "notification_id_blank"
  | "notification_receipt_mismatch"
  | "notification_subject_mismatch"
  | "notification_reply_not_allowed"
  | "notification_marketing_mismatch"
  | "customer_sends_missing"
  | "customer_sends_present"
  | "marketing_enrolments_missing"
  | "marketing_enrolments_present"
  | "marketing_messages_missing"
  | "marketing_messages_present"
  | "evidence_incomplete";

/** The verdict. `ok: true` names the one record and one notification proven. */
export type EvidenceVerdict =
  | {
      readonly ok: true;
      readonly receipt: string;
      readonly recordId: string;
      readonly notificationId: string;
    }
  | { readonly ok: false; readonly failures: readonly EvidenceFailure[] };

type Expected = {
  readonly receipt: string;
  readonly subject: string;
  readonly marketingConsent: boolean;
};

type RecordCodes = {
  readonly malformed: EvidenceFailure;
  readonly id: EvidenceFailure;
  readonly receipt: EvidenceFailure;
  readonly subject: EvidenceFailure;
  readonly reply: EvidenceFailure;
  readonly marketing: EvidenceFailure;
};

const CRM_CODES: RecordCodes = {
  malformed: "crm_record_malformed",
  id: "crm_id_blank",
  receipt: "crm_receipt_mismatch",
  subject: "crm_subject_mismatch",
  reply: "crm_reply_not_allowed",
  marketing: "crm_marketing_mismatch",
};

const NOTIFICATION_CODES: RecordCodes = {
  malformed: "notification_malformed",
  id: "notification_id_blank",
  receipt: "notification_receipt_mismatch",
  subject: "notification_subject_mismatch",
  reply: "notification_reply_not_allowed",
  marketing: "notification_marketing_mismatch",
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonBlank(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
}

function readExpected(
  expected: unknown,
):
  | { readonly ok: true; readonly value: Expected }
  | { readonly ok: false; readonly failures: readonly EvidenceFailure[] } {
  if (!isObject(expected)) return { ok: false, failures: ["expected_missing"] };

  const failures: EvidenceFailure[] = [];
  const receipt = expected["receipt"];
  const subject = expected["subject"];
  const replyConsent = expected["replyConsent"];
  const marketingConsent = expected["marketingConsent"];

  if (typeof receipt !== "string" || !UUID_V4.test(receipt)) {
    failures.push("expected_receipt_invalid");
  }
  if (!nonBlank(subject)) failures.push("expected_subject_invalid");
  if (replyConsent !== true || "reply_consent" in expected) failures.push("expected_reply_not_allowed");
  if (typeof marketingConsent !== "boolean" || "marketing_consent" in expected) {
    failures.push("expected_marketing_invalid");
  }

  if (failures.length > 0) return { ok: false, failures };
  if (
    typeof receipt !== "string" ||
    typeof subject !== "string" ||
    typeof marketingConsent !== "boolean"
  ) {
    return { ok: false, failures: ["expected_missing"] };
  }
  return { ok: true, value: { receipt, subject, marketingConsent } };
}

/**
 * Check one record against the expected enquiry. Returns the record's id when
 * it is a nonblank string, otherwise `null`. Every field is compared strictly:
 * a string `"yes"` is not `true`, and `"no"` is not `false`.
 */
function checkRecord(
  value: unknown,
  expected: Expected,
  codes: RecordCodes,
  failures: EvidenceFailure[],
): string | null {
  if (!isObject(value)) {
    failures.push(codes.malformed);
    return null;
  }

  const id = value["id"];
  const idValue = nonBlank(id) ? id : null;
  if (idValue === null) failures.push(codes.id);
  if (value["receipt"] !== expected.receipt) failures.push(codes.receipt);
  if (value["subject"] !== expected.subject) failures.push(codes.subject);
  if (value["replyConsent"] !== true || "reply_consent" in value) failures.push(codes.reply);
  if (value["marketingConsent"] !== expected.marketingConsent || "marketing_consent" in value) {
    failures.push(codes.marketing);
  }

  return idValue;
}

/** A list that must be present and empty: an absent list proves nothing. */
function checkEmpty(
  value: unknown,
  missing: EvidenceFailure,
  present: EvidenceFailure,
  failures: EvidenceFailure[],
): void {
  if (!Array.isArray(value)) {
    failures.push(missing);
    return;
  }
  if (value.length !== 0) failures.push(present);
}

/**
 * Verify one synthetic qualification run.
 *
 * Returns `{ ok: true, receipt, recordId, notificationId }` only when the run
 * is isolated with automations suppressed, the independent CRM readback holds
 * exactly one record and the internal notification inbox exactly one
 * notification, both carry the expected receipt and subject code with reply
 * permission and the expected marketing answer, their identifiers are nonblank,
 * and nothing was sent to the customer and nothing was enrolled or messaged
 * for marketing. Anything else returns `{ ok: false, failures }`.
 */
export function verifyQualificationEvidence(
  expected: ExpectedEnquiry,
  evidence: unknown,
): EvidenceVerdict {
  const exp = readExpected(expected);
  if (!exp.ok) return { ok: false, failures: exp.failures };
  const want = exp.value;

  if (!isObject(evidence)) return { ok: false, failures: ["evidence_missing"] };

  const failures: EvidenceFailure[] = [];

  if (evidence["isolated"] !== true) failures.push("isolation_unconfirmed");
  if (evidence["automationsSuppressed"] !== true) failures.push("automations_not_suppressed");

  let recordId: string | null = null;
  const readback = evidence["crmReadback"];
  if (!isObject(readback)) {
    failures.push("crm_readback_missing");
  } else {
    if (readback["source"] !== "independent") failures.push("crm_readback_not_independent");
    const records = readback["records"];
    if (!Array.isArray(records)) {
      failures.push("crm_records_missing");
    } else if (records.length === 0) {
      failures.push("crm_record_missing");
    } else if (records.length > 1) {
      failures.push("crm_records_duplicated");
    } else {
      const only: unknown = records[0];
      recordId = checkRecord(only, want, CRM_CODES, failures);
    }
  }

  let notificationId: string | null = null;
  const inbox = evidence["notificationInbox"];
  if (!isObject(inbox)) {
    failures.push("notification_inbox_missing");
  } else {
    const records = inbox["records"];
    if (!Array.isArray(records)) {
      failures.push("notification_records_missing");
    } else if (records.length === 0) {
      failures.push("notification_missing");
    } else if (records.length > 1) {
      failures.push("notifications_duplicated");
    } else {
      const only: unknown = records[0];
      notificationId = checkRecord(only, want, NOTIFICATION_CODES, failures);
    }
  }

  checkEmpty(
    evidence["customerSends"],
    "customer_sends_missing",
    "customer_sends_present",
    failures,
  );
  checkEmpty(
    evidence["marketingEnrolments"],
    "marketing_enrolments_missing",
    "marketing_enrolments_present",
    failures,
  );
  checkEmpty(
    evidence["marketingMessages"],
    "marketing_messages_missing",
    "marketing_messages_present",
    failures,
  );

  if (failures.length > 0) return { ok: false, failures };
  if (recordId === null || notificationId === null) {
    return { ok: false, failures: ["evidence_incomplete"] };
  }
  return { ok: true, receipt: want.receipt, recordId, notificationId };
}
