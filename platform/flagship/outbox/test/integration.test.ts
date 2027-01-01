/** Only the isolated CI service, with the real server/schema.sql and a fresh marker. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import type { CrmContact, CrmGateway } from "../src/crm.ts";
import { createSafeLogger, type LogRecord } from "../src/log.ts";
import { PgOutboxStore, type Queryable } from "../src/pg.ts";
import { createHighLevelGateway } from "../src/highlevel.ts";
import { runOutboxBatch } from "../src/worker.ts";
import { address, enquiries, rehearseDelivery } from "./isolated-delivery.ts";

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

const enabled = process.env["OUTBOX_DISPOSABLE_TEST"] === "yes";
const token = process.env["OUTBOX_FIXTURE_TOKEN"] ?? "";
const CONNECTION_STRING = "postgres://postgres@127.0.0.1:5432/flagship_test";
const pg = enabled ? loadPg() : undefined;
const skipReason = enabled ? undefined : "requires the isolated outbox CI service";
const seeded: string[] = [];

/* --------------------------------------------------------------------- data */

const FICTIONAL_EMAIL = address;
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
    seeded.push(receipt);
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
  if (seeded.length) {
    await client.query("DELETE FROM flagship.enquiries WHERE receipt = ANY($1::uuid[]) AND email = $2", [seeded, FICTIONAL_EMAIL]);
    seeded.length = 0;
  }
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
    assert.match(token, /^[a-f0-9]{64}$/);
    const check = await client.query("SELECT 1 FROM flagship.test_marker WHERE token = $1 AND current_database() = 'flagship_test' AND NOT EXISTS (SELECT FROM flagship.enquiries)", [token]);
    assert.equal(check.rows.length, 1, "requires a fresh disposable database");
    await client.query("SET statement_timeout = '5s'");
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
    await other.query("SET statement_timeout = '5s'");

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

  it("delivers a fictional intake receipt with a restricted worker role", async () => {
    await reset(client);
    await client.query("BEGIN");
    try {
      // The role and the fixture exist only in this rolled-back transaction.
      await client.query("CREATE ROLE flagship_fixture_worker NOLOGIN");
      await client.query("GRANT USAGE ON SCHEMA flagship TO flagship_fixture_worker");
      await client.query("GRANT SELECT (receipt,request_id,product,email,brief,reply_consent,marketing_consent,received_at) ON flagship.enquiries TO flagship_fixture_worker");
      await client.query("GRANT SELECT (receipt,state,attempts,available_at,alert_pending), UPDATE (state,attempts,available_at) ON flagship.outbox TO flagship_fixture_worker");
      const created = await client.query<{receipt:string}>(
        "SELECT flagship.accept_lead($1,$2,$3,$4,$5,$6) AS receipt",
        [randomUUID(), "appforge", FICTIONAL_EMAIL, FICTIONAL_BRIEF, true, false],
      );
      const receipt = created.rows[0]!.receipt;
      await client.query("SET LOCAL ROLE flagship_fixture_worker");
      const rights = await client.query<{allowed:boolean}>(`
        SELECT has_table_privilege('flagship.enquiries','INSERT,UPDATE,DELETE')
          OR has_table_privilege('flagship.outbox','INSERT,DELETE')
          OR has_column_privilege('flagship.outbox','receipt','UPDATE')
          OR has_column_privilege('flagship.outbox','alert_pending','UPDATE')
          OR has_function_privilege('flagship.accept_lead(uuid,text,text,text,boolean,boolean)','EXECUTE') AS allowed
      `);
      assert.equal(rights.rows[0]!.allowed, false);
      const h = harness(client);
      const options = {store:h.store, crm:h.crm, log:h.log, now:Date.now};
      assert.equal((await runOutboxBatch(options)).sent, 1);
      assert.equal((await runOutboxBatch(options)).claimed, 0);
      assert.equal(h.crm.contacts.size, 1);
      assert.equal(h.crm.contacts.get(receipt)?.replyConsent, true);
      assert.equal(h.crm.contacts.get(receipt)?.marketingConsent, false);
      assert.equal((await rowState(client, receipt))?.state, "sent");
    } finally {
      await client.query("ROLLBACK");
    }
  });

  it("keeps two subjects from one email distinct across an unconfirmed record write", async () => {
    await reset(client);
    const h = harness(client);
    const ids: string[] = [];
    for (const product of ["marketing", "service-marketing"]) {
      const created = await client.query<{receipt: string}>(
        "SELECT flagship.accept_lead($1,$2,$3,$4,$5,$6) AS receipt",
        [randomUUID(), product, FICTIONAL_EMAIL, FICTIONAL_BRIEF, true, false],
      );
      ids.push(created.rows[0]!.receipt);
      seeded.push(created.rows[0]!.receipt);
    }
    assert.notEqual(ids[0], ids[1]);
    const records = new Map<string, string>();
    let lost: string | undefined;
    const crm = createHighLevelGateway({
      locationId: "testlocation", token: "fictional-token",
      schemaKey: "custom_objects.website_enquiries",
      uniqueReceiptConfirmed: true, automationsSuppressed: true,
      transport: async request => {
        const { properties } = await request.json() as {
          properties: {receipt: string; subject: string; marketing_consent: string};
        };
        records.set(properties.receipt, properties.subject);
        if (!lost) {
          lost = properties.receipt;
          throw new Error("lost_after_write");
        }
        return Response.json({ record: { id: "record_" + properties.receipt, properties } });
      },
    });
    const options = {store: h.store, crm, log: h.log, now: Date.now,
      baseDelayMs: 60000, maxDelayMs: 60000, batchSize: 2};
    const first = await runOutboxBatch(options);
    assert.equal(first.sent, 1);
    assert.equal(first.retried, 1);
    assert.ok(lost && ids.includes(lost));
    assert.equal((await rowState(client, lost))?.state, "pending");
    await client.query("UPDATE flagship.outbox SET available_at = now() WHERE receipt = $1", [lost]);
    assert.equal((await runOutboxBatch(options)).sent, 1);
    assert.equal((await runOutboxBatch(options)).claimed, 0);
    assert.equal(records.size, 2);
    assert.equal(records.get(ids[0]!), "marketing");
    assert.equal(records.get(ids[1]!), "service-marketing");
    for (const id of ids) {
      assert.equal((await rowState(client, id))?.state, "sent");
    }
    assert.ok(!JSON.stringify(h.records).includes(FICTIONAL_EMAIL));
  });

  it("recovers both consent choices after lost record and alert responses using local sinks", async t => {
    await reset(client);
    const receipts: string[] = [];
    for (const e of enquiries) {
      const created = await client.query<{ receipt: string }>(
        "SELECT flagship.accept_lead($1,$2,$3,$4,$5,$6) AS receipt",
        [randomUUID(), e.product, FICTIONAL_EMAIL, e.brief, true, e.marketingConsent],
      );
      const receipt = created.rows[0]!.receipt;
      receipts.push(receipt);
      seeded.push(receipt);
    }
    assert.notEqual(receipts[0], receipts[1]);
    await rehearseDelivery(t, receipts, () => harness(client).store, Date.now, async () => {
      const due = await client.query(
        "UPDATE flagship.outbox SET available_at = now() WHERE receipt = ANY($1::uuid[]) AND state = 'pending' RETURNING receipt",
        [receipts],
      );
      assert.equal(due.rows.length, 2);
    });
  });

  it("does not lease an immediately due notification retry twice within a pass", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);
    assert.ok(receipt);
    const h = harness(client);
    const options = {
      store: h.store, log: h.log, now: Date.now, baseDelayMs: 0, maxDelayMs: 0,
      crm: { upsertContact: async () => ({ receipt, recordId: "test-record" }) },
    };
    const first = await runOutboxBatch({
      ...options, notifyInternal: async () => { throw new Error("missing_response"); },
    });
    assert.equal(first.claimed, 1);
    assert.equal(first.retried, 1);
    assert.deepEqual(await rowState(client, receipt), { state: "pending", attempts: 1 });
    const second = await runOutboxBatch({
      ...options, notifyInternal: async () => ({ receipt, notificationId: "test-notice" }),
    });
    assert.equal(second.sent, 1);
    assert.deepEqual(await rowState(client, receipt), { state: "sent", attempts: 2 });
  });

  it("preserves a required inbox acknowledgement when the next connection runs CRM-only", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);
    assert.ok(receipt);
    const h = harness(client);
    const crm = { upsertContact: async () => ({ receipt, recordId: "row" }) };
    const initial = await runOutboxBatch({
      store: h.store, crm, log: h.log, now: Date.now, baseDelayMs: 0, maxDelayMs: 0,
      notifyInternal: async () => { throw new Error("inbox offline"); },
    });
    assert.equal(initial.retried, 1);
    await client.query("UPDATE flagship.outbox SET available_at = now() WHERE receipt = $1", [receipt]);
    assert.ok(pg);
    const other = new pg.Client({ connectionString: CONNECTION_STRING });
    await other.connect();
    try {
      await other.query("SET statement_timeout = '5s'");
      const legacy = harness(other);
      assert.equal((await runOutboxBatch({ ...legacy, now: Date.now })).claimed, 0);
      assert.equal(legacy.crm.attempts.length, 0);
      assert.deepEqual(await rowState(other, receipt), { state: "pending", attempts: 1 });
      const alerts: string[] = [];
      const restored = await runOutboxBatch({
        store: harness(other).store, crm, log: h.log, now: Date.now,
        notifyInternal: async alert => {
          alerts.push(alert.receipt);
          return { receipt, notificationId: "notice" };
        },
      });
      assert.equal(restored.sent, 1);
      assert.deepEqual(alerts, [receipt]);
      assert.deepEqual(await rowState(client, receipt), { state: "sent", attempts: 2 });
    } finally {
      await other.end();
    }
  });

  it("pins the alert before the first call and rejects a late CRM-only completion", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);
    assert.ok(receipt);
    const h = harness(client);
    const [claim] = await h.store.claimDue(0, 1, 60_000, [], true);
    assert.equal(claim?.receipt, receipt);
    assert.equal(await h.store.markSent(receipt, 1), false);
    // A pre-migration worker cannot bypass the new completion rule either.
    await assert.rejects(
      client.query("UPDATE flagship.outbox SET state='sent' WHERE receipt=$1", [receipt]),
      { code: "23514" },
    );
    await client.query("UPDATE flagship.outbox SET available_at = now() WHERE receipt = $1", [receipt]);
    const legacy = await runOutboxBatch({ ...h, now: Date.now, maxAttempts: 1 });
    assert.equal(legacy.recovered, 0);
    assert.equal(legacy.claimed, 0);
    const restored = await runOutboxBatch({
      store: harness(client).store, log: h.log, now: Date.now,
      crm: { upsertContact: async () => ({ receipt, recordId: "record" }) },
      notifyInternal: async () => ({ receipt, notificationId: "notice" }),
    });
    assert.equal(restored.recovered, 1);
    assert.equal(restored.sent, 1);
    assert.deepEqual(await rowState(client, receipt), { state: "sent", attempts: 2 });
  });

  it("does not mark an unacknowledged contact sent at the attempt limit", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);
    const h = harness(client);
    const result = await runOutboxBatch({
      store: h.store, now: Date.now, log: h.log, maxAttempts: 1,
      crm: { upsertContact: async () => ({contactId: "  "}) },
    });
    assert.equal(result.sent, 0);
    assert.equal(result.failed, 1);
    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "failed");
    assert.equal(row?.attempts, 1);
  });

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
    await assert.rejects(seed(client, 1, { replyConsent: false }), {code: "23514"});
    const h = harness(client);
    const result = await runOutboxBatch({store: h.store, crm: h.crm, log: h.log, now: Date.now});
    assert.equal(result.claimed, 0);
    assert.equal(h.crm.attempts.length, 0);
  });

  it("does not send again when the last allowed claim crashes", async () => {
    await reset(client);
    const [receipt] = await seed(client, 1);
    const h = harness(client);
    assert.equal((await h.store.claimDue(0, 1, 1000)).length, 1);
    await client.query("UPDATE flagship.outbox SET available_at = now() WHERE receipt = $1", [receipt]);
    await runOutboxBatch({store: h.store, crm: h.crm, log: h.log, now: Date.now, maxAttempts: 1});
    assert.equal(h.crm.attempts.length, 0);
    const row = await rowState(client, receipt!);
    assert.equal(row?.state, "failed");
    assert.equal(row?.attempts, 1);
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
