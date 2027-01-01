import { OUTBOX_SQL } from "./sql.ts";
import type { OutboxStore } from "./store.ts";
import type { ClaimedJob, Enquiry, OutboxRow, OutboxState, RetryOutcome } from "./types.ts";

/**
 * Postgres adapter for the outbox worker.
 *
 * It takes a `query` function rather than importing a driver, so it adds no
 * dependency and can be wired to `pg`, `postgres.js`, or a pooled client without
 * changing this file. `platform/flagship/server` already owns the connection.
 *
 * Clock note: `claimDue` and `recoverExpiredLeases` use the database's `now()`,
 * not the worker's clock. Two workers on two machines must agree on what "due"
 * means, and only the database's clock is shared. The `now` argument is accepted
 * to satisfy the interface and is intentionally unused.
 */

export type QueryResult<Row> = { readonly rows: readonly Row[] };

export type Queryable = <Row>(
  text: string,
  params: readonly unknown[],
) => Promise<QueryResult<Row>>;

/** The snake_case shape `flagship.enquiries` returns. */
export type EnquiryRow = {
  readonly receipt: string;
  readonly request_id: string;
  readonly product: string;
  readonly email: string;
  readonly brief: string;
  readonly reply_consent: boolean;
  readonly marketing_consent: boolean;
  readonly received_at: string | Date;
};

export function toEnquiry(row: EnquiryRow): Enquiry {
  return {
    receipt: row.receipt,
    requestId: row.request_id,
    product: row.product,
    email: row.email,
    brief: row.brief,
    replyConsent: row.reply_consent,
    marketingConsent: row.marketing_consent,
    receivedAt: new Date(row.received_at).getTime(),
  };
}

export class PgOutboxStore implements OutboxStore {
  #query: Queryable;

  constructor(query: Queryable) {
    this.#query = query;
  }

  async recoverExpiredLeases(_now: number, maxAttempts = 5, includeAlerts = false): Promise<number> {
    const { rows } = await this.#query<{ receipt: string }>(
      OUTBOX_SQL.recoverExpiredLeases,
      [maxAttempts, includeAlerts],
    );
    return rows.length;
  }

  async claimDue(
    _now: number, limit: number, leaseMs: number, exclude: readonly string[] = [], requireAlert = false,
  ): Promise<ClaimedJob[]> {
    const statement = requireAlert ? OUTBOX_SQL.claimWithAlert :
      exclude.length ? OUTBOX_SQL.claimDueExcluding : OUTBOX_SQL.claimDue;
    const claimed = await this.#query<{ receipt: string; attempts: number }>(
      statement,
      requireAlert || exclude.length ? [limit, leaseMs, exclude] : [limit, leaseMs],
    );
    if (claimed.rows.length === 0) return [];

    const receipts = claimed.rows.map((row) => row.receipt);
    const enquiries = await this.#query<EnquiryRow>(OUTBOX_SQL.loadEnquiries, [receipts]);
    const byReceipt = new Map(enquiries.rows.map((row) => [row.receipt, row]));

    const jobs: ClaimedJob[] = [];
    for (const row of claimed.rows) {
      const enquiry = byReceipt.get(row.receipt);
      if (!enquiry) continue;
      jobs.push({ receipt: row.receipt, attempt: row.attempts, enquiry: toEnquiry(enquiry) });
    }
    return jobs;
  }

  async markSent(receipt: string, attempt: number, alertConfirmed = false): Promise<boolean> {
    const statement = alertConfirmed ? OUTBOX_SQL.markSentAfterAlert : OUTBOX_SQL.markSent;
    const { rows } = await this.#query<{ receipt: string }>(statement, [
      receipt,
      attempt,
    ]);
    return rows.length > 0;
  }

  async markRetry(
    receipt: string,
    attempt: number,
    nextAt: number,
    maxAttempts: number,
  ): Promise<RetryOutcome> {
    const { rows } = await this.#query<{ state: OutboxState }>(OUTBOX_SQL.markRetry, [
      receipt,
      attempt,
      maxAttempts,
      new Date(nextAt).toISOString(),
    ]);
    const state = rows[0]?.state;
    if (state === "pending") return "retried";
    if (state === "failed") return "failed";
    return "stale";
  }

  async markFailed(receipt: string, attempt: number): Promise<boolean> {
    const { rows } = await this.#query<{ receipt: string }>(OUTBOX_SQL.markFailed, [
      receipt,
      attempt,
    ]);
    return rows.length > 0;
  }

  async get(receipt: string): Promise<OutboxRow | undefined> {
    const { rows } = await this.#query<{
      receipt: string;
      state: OutboxState;
      attempts: number;
      available_at: string | Date;
    }>(
      `SELECT receipt, state, attempts, available_at FROM flagship.outbox WHERE receipt = $1`,
      [receipt],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      receipt: row.receipt,
      state: row.state,
      attempts: row.attempts,
      availableAt: new Date(row.available_at).getTime(),
    };
  }
}
