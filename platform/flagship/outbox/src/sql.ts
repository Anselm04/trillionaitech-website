/**
 * The exact SQL the worker expects, written against the confirmed schema.
 *
 * This is the reusable half of the worker: the algorithm in `worker.ts` is pure
 * against the `OutboxStore` interface, and a Postgres adapter (`pg.ts`) executes
 * these strings. `test/sql.test.ts` asserts the clauses the algorithm depends on,
 * so a future edit cannot quietly remove a guarantee the worker relies on.
 *
 * `available_at` carries two meanings, disambiguated by `state`:
 *   pending    -> earliest claim time (retry backoff)
 *   processing -> lease deadline (reclaimable once passed)
 */

export const OUTBOX_SQL = {
  /**
   * Return abandoned leases to the queue.
   *
   * A `processing` row whose lease deadline has passed belongs to a worker that
   * died or stalled. Putting it back is what makes delivery at-least-once
   * rather than at-most-once.
   */
  recoverExpiredLeases: `
    UPDATE flagship.outbox
       SET state = CASE WHEN attempts >= $1 THEN 'failed' ELSE 'pending' END, available_at = now()
     WHERE state = 'processing' AND available_at <= now()
       AND ($2::boolean OR NOT alert_pending)
    RETURNING receipt
  `,

  /**
   * Claim up to $1 due rows, leasing each for $2 milliseconds.
   *
   * `FOR UPDATE SKIP LOCKED` is what makes concurrent workers safe: a row
   * another worker is claiming is skipped rather than waited on, so N workers
   * claim N disjoint sets instead of blocking or double-claiming.
   */
  claimDue: claimSql(false),
  claimDueExcluding: claimSql(true),
  claimWithAlert: claimSql(true, true),

  /** Load the enquiry behind each claimed receipt. */
  loadEnquiries: `
    SELECT receipt, request_id, product, email, brief,
           reply_consent, marketing_consent, received_at
      FROM flagship.enquiries
     WHERE receipt = ANY($1::uuid[])
  `,

  /**
   * Record delivery.
   *
   * The `state` and `attempts` guards are the completion fence: if the lease
   * expired and another worker re-claimed the row, `attempts` has moved on and
   * this update matches nothing, so a stale worker cannot overwrite a live
   * worker's outcome.
   */
  markSent: `
    UPDATE flagship.outbox
       SET state = 'sent'
     WHERE receipt = $1 AND state = 'processing' AND attempts = $2
       AND NOT alert_pending
    RETURNING receipt
  `,

  markSentAfterAlert: `
    UPDATE flagship.outbox
       SET state = 'sent', alert_pending = false
     WHERE receipt = $1 AND state = 'processing' AND attempts = $2
       AND alert_pending
    RETURNING receipt
  `,

  /**
   * Reschedule, or give up once $3 attempts have been spent. Same fence, so a
   * stale worker cannot reschedule a row someone else now owns.
   */
  markRetry: `
    UPDATE flagship.outbox
       SET state = CASE WHEN attempts >= $3 THEN 'failed' ELSE 'pending' END,
           available_at = CASE WHEN attempts >= $3 THEN available_at ELSE $4::timestamptz END
     WHERE receipt = $1 AND state = 'processing' AND attempts = $2
    RETURNING state
  `,

  /** Terminal failure that retrying cannot fix — for example missing consent. */
  markFailed: `
    UPDATE flagship.outbox
       SET state = 'failed'
     WHERE receipt = $1 AND state = 'processing' AND attempts = $2
    RETURNING receipt
  `,
} as const;

// Exclude prior receipts in the locked selection, before incrementing any
// attempts. A retry can become due while another notification is in flight.
function claimSql(exclude: boolean, requireAlert = false): string {
  return `
    UPDATE flagship.outbox o
       SET state = 'processing',
           ${requireAlert ? "alert_pending = true," : ""}
           attempts = o.attempts + 1,
           available_at = now() + ($2::int * interval '1 millisecond')
     WHERE o.receipt IN (
             SELECT receipt
               FROM flagship.outbox
              WHERE state = 'pending' AND available_at <= now()
                ${requireAlert ? "" : "AND NOT alert_pending"}
                ${exclude ? "AND receipt <> ALL($3::uuid[])" : ""}
              ORDER BY available_at
              FOR UPDATE SKIP LOCKED
              LIMIT $1
           )
    RETURNING o.receipt, o.attempts
  `;
}
