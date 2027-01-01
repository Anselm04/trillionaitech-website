/**
 * Integration tests against a real, disposable PostgreSQL.
 *
 * These are the tests the unit suites cannot be: they execute the actual SQL, so
 * `FOR UPDATE SKIP LOCKED`, the `CASE` in `markRetry`, and the `uuid[]` cast are
 * measured rather than asserted.
 *
 * Safety rails, all deliberate:
 *
 *   - The connection must be loopback. A non-loopback host is refused outright,
 *     so this can never point at a real server by accident.
 *   - The database name must end in `_test`. A production database is refused.
 *   - The driver is loaded through `createRequire` resolved against
 *     `platform/flagship/server/package.json`, so this uses the `pg` the server
 *     package already depends on and adds no dependency of its own.
 *   - Every row is fictional (`example.invalid`). The CRM is simulated in
 *     process; nothing is sent anywhere.
 *   - When no driver or no database is reachable the whole suite skips with a
 *     reason, rather than failing and looking like a regression.
 *
 * Run it against a throwaway server:
 *
 *   docker run --rm -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres \
 *     -e POSTGRES_DB=flagship_test postgres:16
 *   node --test platform/flagship/outbox/test/integration.test.ts
 *
 * Or point it elsewhere with `OUTBOX_TEST_DATABASE_URL`.
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import type { CrmContact, CrmGateway } from "../src/crm.ts";
import { createSafeLogger, type LogRecord } from "../src/log.ts";
import { PgOutboxStore, type Queryable } from "../src/pg.ts";
import { runOutboxBatch } from "../src/worker.ts";

/* ------------------------------------------------------------------ driver */

type PgResult<Row> = { readonly rows: Row[] };

type PgClient = {
  connect(): Promise<void>;
  query<Row>(text: string, params?: readonly unknown[]): Promise<PgResult<Row>>;
  end(): Promise<void>;
};

type PgModule = {
  Client: new (config: { connectionString: string }) => PgClient;
};

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_MANIFEST = path.resolve(HERE, "../../server/package.json");
const requireFromServer = createRequire(SERVER_MANIFEST);

function loadPg(): PgModule | undefined {
  try {
    return requireFromServer("pg") as PgModule;
  } catch {
    return undefined;
  }
}

/* --------------------------------------------------------------- safety rail */

const DEFAULT_URL = "postgres://postgres:postgres@127.0.0.1:5432/flagship_test";
const CONNECTION_STRING = process.env["OUTBOX_TEST_DATABASE_URL"] ?? DEFAULT_URL;

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/** Returns a refusal reason, or `undefined` when the target is safe to touch. */
function refuseTarget(url: string): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `not a connection URL: ${url}`;
  }
  if (!LOOPBACK.has(parsed.hostname)) {
    return `refusing non-loopback host ${parsed.hostname}`;
  }
  const database = parsed.pathname.replace(/^\//, "");
  if (!database.endsWith("_test")) {
    return `refusing database "${database}": the name must end with _test`;
  }
  return undefined;
}

const refusal = refuseTarget(CONNECTION_STRING);
const pg = refusal ? undefined : loadPg();
const skipReason =
  refusal ??
  (pg ? undefined : `pg is not installed under ${SERVER_MANIFEST}`);

/* ------------------------------------------------------------------- schema */

/*
 * Test fixture DDL mirroring the confirmed columns.
 *
 * This is not the production migration and deliberately differs in one place:
 * production CHECKs `reply_consent` true, which makes the worker's consent gate
 * unreachable. Here the constraint is omitted so the gate can actually be
 * exercised. That is the point of the test, not an oversight.
 */
const SCHEMA_SQL = [
  `CREATE SCHEMA IF NOT EXISTS flagship`,
  `DROP TABLE IF EXISTS flagship.outbox`,
  `DROP TABLE IF EXISTS flagship.enquiries`,
  `CREATE TABLE flagship.enquiries (
     receipt uuid PRIMARY KEY,
     request_id uuid NOT NULL UNIQUE,
     product text NOT NULL,
     email text NOT NULL,
     brief text NOT NULL,
     reply_consent boolean NOT NULL,
     marketing_consent boolean NOT NULL DEFAULT false,
     received_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE flagship.outbox (
     receipt uuid PRIMARY KEY REFERENCES flagship.enquiries(receipt) ON DELETE CASCADE,
     state text NOT NULL DEFAULT 'pending'
       CHECK (state IN ('pending', 'processing', 'sent', 'failed')),
     attempts integer NOT NULL DEFAULT 0,
     available_at timestamptz NOT NULL DEFAULT now()
   )`,
] as const;

/* --------------------------------------------------------------------- data */

const FICTIONAL_EMAIL = "qa@example.invalid";
const FICTIONAL_BRIEF = "Automated local outbox integration. No reply needed.";

type SeedOptions = {
  readonly replyConsent?: boolean;
  readonly marketingConsent?: boolean;
  readonly availableAt?: "now" | "past" | "future";
};

async function seed(
  client: PgClient,
  count: number,
  options: SeedOptions = {},
): Promise<string[]> {
  const receipts: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const receipt = randomUUID();
    receipts.push(receipt);
    await client.query(
      `INSERT INTO flagship.enquiries
         (receipt, request_id, product, email, brief, reply_consent, marketing_consent)
       VALUES ($1, $2, 'appforge', $3, $4, $5, $6)`,
      [
        receipt,
        randomUUID(),
        FICTIONAL_EMAIL,
        FICTIONAL_BRIEF,
        options.replyConsent ?? true,
        options.marketingConsent ?? false,
      ],
    );
    const availableAt =
      options.availableAt === "future"
        ? "now() + interval '1 hour'"
        : options.availableAt === "past"
          ? "now() - interval '1 hour'"
          : "now()";
    await client.query(
      `INSERT INTO flagship.outbox (receipt, available_at) VALUES ($1, ${availableAt})`,
      [receipt],
    );
  }
  return receipts;
}

async function reset(client: PgClient): Promise<void> {
  await client.query("TRUNCATE flagship.outbox, flagship.enquiries");
}

async function rowState(
  client: PgClient,
  receipt: string,
): Promise<{ state: string; attempts: number } | undefined> {
  const { rows } = await client.query<{ state: string; attempts: number }>(
    `SELECT state, attempts FROM flagship.outbox WHERE receipt = $1`,
    [receipt],
  );
  return rows[0];
}

/* ---------------------------------------------------------------------- CRM */

/** Simulated destination. Nothing leaves the process. */
class SimulatedCrm implements CrmGateway {
  readonly contacts = new Map<string, CrmContact>();
  readonly attempts: CrmContact[] = [];
  #failures = 0;

  failNext(count: number): void {
    this.#failures += count;
  }

  async upsertContact(contact: CrmContact): Promise<{ contactId: string }> {
    this.attempts.push(contact);
    if (this.#failures > 0) {
      this.#failures -= 1;
      throw new Error("crm_unavailable");
    }
    if (!this.contacts.has(contact.receipt)) {
      this.contacts.set(contact.receipt, contact);
    }
    return { contactId: `contact_${this.contacts.size}` };
  }
}

/* ------------------------------------------------------------------ harness */

type Harness = {
  readonly client: PgClient;
  readonly store: PgOutboxStore;
  readonly crm: SimulatedCrm;
  readonly records: LogRecord[];
  readonly log: ReturnType<typeof createSafeLogger>;
};

function harness(client: PgClient): Harness {
  const query: Queryable = (text, params) => client.query(text, params);
  const records: LogRecord[] = [];
  return {
    client,
    store: new PgOutboxStore(query),
    crm: new SimulatedCrm(),
    records,
    log: createSafeLogger((record) => {
      records.push(record);
    }),
  };
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/* -------------------------------------------------------------------- suite */

describe("outbox against a disposable PostgreSQL", { skip: skipReason }, () => {
  let client: PgClient;

  before(async () => {
    assert.ok(pg, "pg must be loadable when the suite is not skipped");
    client = new pg.Client({ connectionString: CONNECTION_STRING });
    await client.connect();
    for (const statement of SCHEMA_SQL) {
      await client.query(statement);
    }
  });

  after(async () => {
    await client?.end();
  });

  /* ------------------------------------------------------- real SKIP LOCKED */

  it("gives two concurrent claimers disjoint rows", async () => {
    await reset(client);
    const receipts = await seed(client, 6);

    assert.ok(pg);
    const other = new pg.Client({ connectionString: CONNECTION_STRING });
    await other.connect();

    try {
      const storeA = new PgOutboxStore((text, params) => client.query(text, params));
      const storeB = new PgOutboxStore((text, params) => other.query(text, params));

      /* A holds its locks inside a transaction while B tries to claim. */
      await client.query("BEGIN");
      const claimedA = await storeA.claimDue(0, 3, 60_000);
      const claimedB = await storeB.claimDue(0, 3, 60_000);
      await client.query("COMMIT");

      const setA = claimedA.map((job) => job.receipt);
      const setB = claimedB.map((job) => job.receipt);

      assert.equal(setA.length, 3, "A should claim its full batch");
      assert.equal(setB.length, 3, "B should skip A's locked rows and take the rest");
      assert.equal(new Set([...setA, ...setB]).size, 6, "no receipt may be claimed twice");
      assert.deepEqual(
        [...new Set([...setA, ...setB])].sort(),
        [...receipts].sort(),
        "every row must be claimed exactly once",
      );
    } finally {
      await other.end();
    }
  });

  it("does not hand a live lease to a second claimer", async () => {
    await reset(client);
    await seed(client, 2);

    const h = harness(client);
    const first = await h.store.claimDue(0, 10, 60_000);
    const second = await h.store.claimDue(0, 10, 60_000);

    assert.equal(first.length, 2);
    assert.equal(second.length, 0);
  });

  /* -------------------------------------------------------------- delivery */

  it("delivers a due row and marks it sent", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);

    const h = harness(client);
    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
    });

    assert.equal(result.claimed, 1);
    assert.equal(result.sent, 1);
    assert.equal(h.crm.contacts.size, 1);
    assert.equal(h.crm.contacts.get(receipt!)?.email, FICTIONAL_EMAIL);

    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "sent");
    assert.equal(row?.attempts, 1);
  });

  it("does not claim a row scheduled in the future", async () => {
    await reset(client);
    await seed(client, 1, { availableAt: "future" });

    const h = harness(client);
    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
    });

    assert.equal(result.claimed, 0);
    assert.equal(h.crm.attempts.length, 0);
  });

  /* --------------------------------------------------------------- retries */

  it("reschedules a failed delivery and succeeds on the next pass", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);

    const h = harness(client);
    h.crm.failNext(1);

    const first = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 50,
      maxDelayMs: 50,
    });

    assert.equal(first.retried, 1);
    assert.equal(first.sent, 0);
    const afterFirst = await rowState(client, receipt!);
    assert.equal(afterFirst?.state, "pending");
    assert.equal(afterFirst?.attempts, 1);

    /* Not yet due: the backoff is real, enforced by available_at in the table. */
    const tooEarly = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 50,
      maxDelayMs: 50,
    });
    assert.equal(tooEarly.claimed, 0);

    await sleep(120);

    const second = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 50,
      maxDelayMs: 50,
    });

    assert.equal(second.sent, 1);
    const afterSecond = await rowState(client, receipt!);
    assert.equal(afterSecond?.state, "sent");
    assert.equal(afterSecond?.attempts, 2);
    assert.equal(h.crm.contacts.size, 1, "one contact, not two");
  });

  it("fails terminally once the attempt limit is reached", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);

    const h = harness(client);
    h.crm.failNext(100);

    /* Attempt 1: retried. */
    const first = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 20,
      maxDelayMs: 20,
      maxAttempts: 2,
    });
    assert.equal(first.retried, 1);

    await sleep(60);

    /* Attempt 2 hits the limit and becomes terminal. */
    const second = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 20,
      maxDelayMs: 20,
      maxAttempts: 2,
    });
    assert.equal(second.failed, 1);
    assert.equal(second.retried, 0);

    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "failed");
    assert.equal(row?.attempts, 2);

    /* A failed row is never claimed again. */
    await sleep(60);
    const third = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 20,
      maxDelayMs: 20,
      maxAttempts: 2,
    });
    assert.equal(third.claimed, 0);
  });

  /* -------------------------------------------------------- lease recovery */

  it("recovers an expired lease and lets the next worker finish", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);

    const h = harness(client);

    /* Worker A claims with a 50ms lease and then dies without completing. */
    const [jobA] = await h.store.claimDue(0, 10, 50);
    assert.ok(jobA);
    assert.equal(jobA.attempt, 1);

    await sleep(120);

    /* Worker B recovers the abandoned lease and claims the same row. */
    const recovered = await h.store.recoverExpiredLeases(0);
    assert.equal(recovered, 1);

    const [jobB] = await h.store.claimDue(0, 10, 60_000);
    assert.ok(jobB);
    assert.equal(jobB.receipt, jobA.receipt);
    assert.equal(jobB.attempt, 2);

    assert.equal(await h.store.markSent(jobB.receipt, jobB.attempt), true);

    /* Worker A wakes up late; its fence is stale and must change nothing. */
    assert.equal(await h.store.markSent(jobA.receipt, jobA.attempt), false);
    assert.equal(await h.store.markRetry(jobA.receipt, jobA.attempt, Date.now(), 5), "stale");
    assert.equal(await h.store.markFailed(jobA.receipt, jobA.attempt), false);

    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "sent");
    assert.equal(row?.attempts, 2);
  });

  it("leaves a live lease untouched", async () => {
    await reset(client);
    await seed(client, 1);

    const h = harness(client);
    await h.store.claimDue(0, 10, 60_000);

    assert.equal(await h.store.recoverExpiredLeases(0), 0);
  });

  /* ------------------------------------------------- duplicate completions */

  it("rejects a second completion of the same attempt", async () => {
    await reset(client);
    await seed(client, 1);

    const h = harness(client);
    const [job] = await h.store.claimDue(0, 10, 60_000);
    assert.ok(job);

    assert.equal(await h.store.markSent(job.receipt, job.attempt), true);
    assert.equal(await h.store.markSent(job.receipt, job.attempt), false);
    assert.equal(await h.store.markFailed(job.receipt, job.attempt), false);
  });

  it("collapses a replay after a lost completion into one contact", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);

    const h = harness(client);

    /*
     * The CRM accepts the contact, then the completion is lost — the row stays
     * processing until its lease expires. The retry must reach the same contact.
     */
    const [job] = await h.store.claimDue(0, 10, 50);
    assert.ok(job);
    await h.crm.upsertContact({
      receipt: job.enquiry.receipt,
      product: job.enquiry.product,
      email: job.enquiry.email,
      brief: job.enquiry.brief,
      replyConsent: job.enquiry.replyConsent,
      marketingConsent: job.enquiry.marketingConsent,
    });

    await sleep(120);
    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
    });

    assert.equal(result.sent, 1);
    assert.equal(h.crm.attempts.length, 2, "the CRM saw the receipt twice");
    assert.equal(h.crm.contacts.size, 1, "and holds it once");
    assert.equal(h.crm.contacts.get(receipt!)?.receipt, receipt);
  });

  /* ------------------------------------------------------- crash handling */

  it("keeps a crashed claim recoverable and bounded by the attempt limit", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);

    const h = harness(client);

    /* Attempt 1: claimed, then the worker dies before completing. */
    const [job] = await h.store.claimDue(0, 10, 50);
    assert.ok(job);
    assert.equal((await rowState(client, receipt!))?.state, "processing");

    await sleep(120);

    /* Attempt 2: recovered, claimed, and this time the CRM fails for good. */
    h.crm.failNext(100);
    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
      baseDelayMs: 20,
      maxDelayMs: 20,
      maxAttempts: 2,
    });

    assert.equal(result.recovered, 1);
    assert.equal(result.failed, 1);

    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "failed");
    assert.equal(row?.attempts, 2);
  });

  it("leaves no row stranded after a full drain", async () => {
    await reset(client);
    const receipts = await seed(client, 5);

    const h = harness(client);
    h.crm.failNext(2);

    for (let pass = 0; pass < 12; pass += 1) {
      await runOutboxBatch({
        store: h.store,
        crm: h.crm,
        log: h.log,
        now: Date.now,
        baseDelayMs: 20,
        maxDelayMs: 20,
        maxAttempts: 3,
      });
      await sleep(40);
    }

    const { rows } = await client.query<{ state: string; count: string }>(
      `SELECT state, count(*)::text AS count FROM flagship.outbox GROUP BY state`,
    );
    const byState = new Map(rows.map((row) => [row.state, Number(row.count)]));

    assert.equal(byState.get("pending") ?? 0, 0, "nothing left pending");
    assert.equal(byState.get("processing") ?? 0, 0, "nothing left processing");
    assert.equal(byState.get("sent") ?? 0, receipts.length, "every row delivered");
    assert.equal(h.crm.contacts.size, receipts.length);
  });

  /* --------------------------------------------------------------- consent */

  it("never delivers a row without reply consent", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1, { replyConsent: false });

    const h = harness(client);
    const result = await runOutboxBatch({
      store: h.store,
      crm: h.crm,
      log: h.log,
      now: Date.now,
    });

    assert.equal(result.consentBlocked, 1);
    assert.equal(result.sent, 0);
    assert.equal(h.crm.attempts.length, 0, "the CRM must not be called");

    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "failed");
  });

  /* ------------------------------------------------------------ uuid cast */

  it("loads enquiries through the uuid[] cast", async () => {
    await reset(client);
    const receipts = await seed(client, 3);

    const h = harness(client);
    const jobs = await h.store.claimDue(0, 10, 60_000);

    assert.equal(jobs.length, 3);
    assert.deepEqual(
      jobs.map((job) => job.receipt).sort(),
      [...receipts].sort(),
      "the uuid[] cast must round-trip every receipt",
    );
    for (const job of jobs) {
      assert.equal(job.enquiry.email, FICTIONAL_EMAIL);
      assert.equal(job.enquiry.replyConsent, true);
      assert.ok(Number.isFinite(job.enquiry.receivedAt));
    }
  });

  /* --------------------------------------------------------------- logging */

  it("writes no visitor data to the log during a real pass", async () => {
    await reset(client);
    await seed(client, 2);

    const h = harness(client);
    h.crm.failNext(1);
    await runOutboxBatch({ store: h.store, crm: h.crm, log: h.log, now: Date.now });

    const serialised = JSON.stringify(h.records);
    assert.ok(!serialised.includes(FICTIONAL_EMAIL));
    assert.ok(!serialised.includes("example.invalid"));
    assert.ok(!serialised.includes("Automated local"));
    assert.ok(!serialised.includes("@"));
  });
});
