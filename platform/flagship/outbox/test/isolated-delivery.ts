/**
 * Local contract test only. Exercise the real HighLevel adapter without fetch.
 * Reopen a temporary CRM and inbox after each pass. No data is exported.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import type { ExpectedEnquiry, QualificationEvidence } from "../src/evidence.ts";
import { createHighLevelGateway } from "../src/highlevel.ts";
import { silentLogger } from "../src/log.ts";
import type { OutboxStore } from "../src/store.ts";
import { parseUniqueJson } from "../src/unique-json.ts";
import { runOutboxBatch, type InternalAlert } from "../src/worker.ts";

export const enquiries = [
  { product: "marketing", marketingConsent: false, brief: "Fictional bakery product enquiry." },
  { product: "service-marketing", marketingConsent: true, brief: "Un plan para mi panadería ficticia." },
] as const;
export const address = "qa@example.invalid";

type Properties = {
  receipt: string; subject: string; email: string; brief: string;
  reply_consent: string; marketing_consent: string;
};

function localCrm(file: string) {
  return createHighLevelGateway({
    locationId: "isolated", token: "fictional-token",
    schemaKey: "custom_objects.website_enquiries",
    uniqueReceiptConfirmed: true, automationsSuppressed: true,
    async transport(request) {
      const { properties } = await request.json() as { properties: Properties };
      assert.equal(request.url, "https://services.leadconnectorhq.com/objects/custom_objects.website_enquiries/records/upsert");
      assert.equal(properties.email, address);
      const db = new DatabaseSync(file);
      try {
        const record = db.prepare(`
          INSERT INTO records (receipt, id, payload) VALUES (?, ?, ?)
          ON CONFLICT(receipt) DO UPDATE SET attempts = attempts + 1
            WHERE payload = excluded.payload
          RETURNING id, payload, attempts
        `).get(properties.receipt, randomUUID(), JSON.stringify(properties));
        assert.ok(record, "the receipt was replayed with different fields");
        if (record.attempts === 1) throw new Error("lost_after_record");
        return Response.json({ record: { id: record.id, properties: JSON.parse(String(record.payload)) } });
      } finally {
        db.close();
      }
    },
  });
}

function localInbox(root: string) {
  return async (alert: InternalAlert) => {
    assert.match(alert.receipt, /^[0-9a-f-]{36}$/);
    const notificationId = "notice-" + alert.receipt;
    const path = join(root, "new", notificationId);
    const message = [
      "From: outbox@example.invalid", "To: team@example.invalid",
      "Message-ID: <" + notificationId + "@example.invalid>",
      "Subject: TEST enquiry", "Content-Type: application/json", "", JSON.stringify(alert),
    ].join("\r\n");
    try {
      writeFileSync(path, message, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      assert.equal(readFileSync(path, "utf8"), message);
      return { notificationId, receipt: alert.receipt };
    }
    throw new Error("lost_after_notice");
  };
}

function readback(file: string, root: string, expected: ExpectedEnquiry[], attempts: number) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const rows = db.prepare("SELECT * FROM records").all();
    assert.equal(rows.length, 2);
    const records = rows.map(row => {
      assert.equal(row.attempts, attempts);
      const data = parseUniqueJson(String(row.payload)) as Properties;
      assert.equal(data.receipt, row.receipt);
      assert.equal(data.email, address);
      assert.equal(data.brief, enquiries.find(e => e.product === data.subject)?.brief);
      assert.equal(data.reply_consent, "yes");
      assert.match(data.marketing_consent, /^(yes|no)$/);
      return {
        id: String(row.id), subject: data.subject, receipt: data.receipt,
        replyConsent: data.reply_consent === "yes", marketingConsent: data.marketing_consent === "yes",
      };
    });
    const messages = ["new", "cur"].flatMap(dir => readdirSync(join(root, dir)).map(name => {
      const raw = readFileSync(join(root, dir, name), "utf8");
      const parts = raw.split("\r\n\r\n");
      assert.equal(parts.length, 2);
      const headers = parts[0]!.split("\r\n");
      assert.deepEqual(headers.filter(h => /^to:/i.test(h)), ["To: team@example.invalid"]);
      assert.ok(headers.includes("Message-ID: <" + name + "@example.invalid>"));
      assert.ok(headers.includes("Subject: TEST enquiry"));
      const payload = parseUniqueJson(parts[1]!) as InternalAlert;
      assert.deepEqual(Object.keys(payload).sort(), ["marketingConsent", "receipt", "replyConsent", "subject"]);
      return { ...payload, id: name };
    }));
    assert.equal(messages.length, attempts === 1 ? 0 : 2);
    // Only the two local sinks exist. Every stored row and message was checked
    // above, and attempts to bypass them via fetch fail the run.
    return expected.map(item => ({
      expected: item,
      evidence: {
        isolated: true, automationsSuppressed: true,
        crmReadback: { source: "independent", records: records.filter(r => r.receipt === item.receipt) },
        notificationInbox: { records: messages.filter(m => m.receipt === item.receipt) },
        customerSends: [], marketingEnrolments: [], marketingMessages: [],
      } satisfies QualificationEvidence,
    }));
  } finally {
    db.close();
  }
}

export async function rehearseDelivery(
  t: TestContext, receipts: string[], store: () => OutboxStore,
  now: () => number, makeDue: () => Promise<void>,
) {
  const network = t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  const root = mkdtempSync(join(tmpdir(), "isolated-outbox-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    assert.equal(network.mock.callCount(), 0);
  });
  for (const dir of ["new", "cur", "tmp"]) mkdirSync(join(root, dir), { mode: 0o700 });
  const file = join(root, "records.sqlite");
  const db = new DatabaseSync(file);
  try {
    db.exec(`CREATE TABLE records (
      receipt TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE,
      payload TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 1
    ) STRICT`);
  } finally {
    db.close();
  }
  const expected = enquiries.map((e, i) => ({
    receipt: receipts[i]!, subject: e.product, replyConsent: true, marketingConsent: e.marketingConsent,
  }));
  const pass = () => runOutboxBatch({
    store: store(), now, log: silentLogger, crm: localCrm(file), notifyInternal: localInbox(root),
    batchSize: 2, maxAttempts: 3, baseDelayMs: 60_000, maxDelayMs: 60_000,
  });
  const check = fileURLToPath(new URL("../src/check-run.ts", import.meta.url));
  let previous;
  for (const attempt of [1, 2, 3]) {
    if (attempt > 1) await makeDue();
    const result = await pass();
    assert.equal(result.claimed, 2);
    assert.equal(result.sent, attempt === 3 ? 2 : 0);
    assert.equal(result.retried, attempt === 3 ? 0 : 2);
    assert.equal((await pass()).claimed, 0);
    for (const receipt of receipts) {
      const row = await store().get(receipt);
      assert.equal(row?.attempts, attempt);
      assert.equal(row?.state, attempt === 3 ? "sent" : "pending");
    }
    const data = readback(file, root, expected, attempt);
    if (attempt === 3) assert.deepEqual(data, previous, "retry must preserve record and alert identities");
    previous = data;
    const input = JSON.stringify(data);
    assert.doesNotMatch(input, /@|bakery|panadería|fictional-token/);
    const verified = spawnSync(process.execPath, [check], { input, encoding: "utf8", timeout: 10_000 });
    assert.equal(verified.status, attempt === 1 ? 1 : 0);
    assert.match(verified.stdout + verified.stderr, attempt === 1 ? /notification_missing/ : /independent review/);
  }
}
