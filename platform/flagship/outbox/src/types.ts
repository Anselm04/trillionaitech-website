/**
 * Domain types for the flagship CRM outbox.
 *
 * These mirror the confirmed PostgreSQL schema exactly:
 *
 *   flagship.enquiries(receipt uuid pk, request_id uuid unique, product, email,
 *                      brief, reply_consent, marketing_consent, received_at)
 *   flagship.outbox(receipt uuid pk -> enquiries, state pending|processing|sent|failed,
 *                   attempts int, available_at timestamptz, alert_pending boolean)
 *
 * `available_at` carries two meanings, disambiguated by `state`:
 *
 *   state = 'pending'    -> the earliest time this row may be claimed (retry backoff)
 *   state = 'processing' -> the lease deadline; once passed the row is reclaimable
 *
 * The confirmed schema has no separate lease column, so the lease lives in
 * `available_at`. The store manages the pending alert flag internally.
 */

export type OutboxState = "pending" | "processing" | "sent" | "failed";

export type Enquiry = {
  readonly receipt: string;
  readonly requestId: string;
  readonly product: string;
  readonly email: string;
  readonly brief: string;
  readonly replyConsent: boolean;
  readonly marketingConsent: boolean;
  readonly receivedAt: number;
};

export type OutboxRow = {
  readonly receipt: string;
  readonly state: OutboxState;
  readonly attempts: number;
  readonly availableAt: number;
};

export type ClaimedJob = {
  readonly receipt: string;
  /**
   * `attempts` after the claim increment. This doubles as the completion fence
   * token: a worker may only record an outcome for the attempt it claimed.
   */
  readonly attempt: number;
  readonly enquiry: Enquiry;
};

export type RetryOutcome = "retried" | "failed" | "stale";
