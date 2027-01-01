import { createSafeLogger, type LogRecord } from "../src/log.ts";
import { InMemoryCrm } from "../src/crm.ts";
import { InMemoryOutboxStore, type OutboxSeed } from "../src/store.ts";
import type { Enquiry } from "../src/types.ts";

/**
 * Shared test scaffolding.
 *
 * Every value here is fictional. `example.invalid` is reserved by RFC 2606 and
 * can never resolve, so a test that accidentally leaked a request would fail to
 * connect rather than reach a real destination.
 */

export const FICTIONAL_EMAIL = "qa@example.invalid";
export const FICTIONAL_BRIEF = "Automated local outbox qualification. No reply needed.";

let receiptCounter = 0;

/** A stable, obviously-fake receipt. */
export function makeReceipt(label = "r"): string {
  receiptCounter += 1;
  const suffix = String(receiptCounter).padStart(4, "0");
  return `00000000-0000-4000-8000-${label}${suffix}`.slice(0, 36).padEnd(36, "0");
}

export function makeEnquiry(overrides: Partial<Enquiry> = {}): Enquiry {
  const receipt = overrides.receipt ?? makeReceipt();
  return {
    receipt,
    requestId: overrides.requestId ?? receipt,
    product: overrides.product ?? "appforge",
    email: overrides.email ?? FICTIONAL_EMAIL,
    brief: overrides.brief ?? FICTIONAL_BRIEF,
    replyConsent: overrides.replyConsent ?? true,
    marketingConsent: overrides.marketingConsent ?? false,
    receivedAt: overrides.receivedAt ?? 1_700_000_000_000,
  };
}

export type Harness = {
  readonly store: InMemoryOutboxStore;
  readonly crm: InMemoryCrm;
  readonly records: LogRecord[];
  readonly log: ReturnType<typeof createSafeLogger>;
  readonly now: () => number;
  /** Advance the injected clock. */
  readonly advance: (ms: number) => void;
};

export function harness(seeds: readonly OutboxSeed[], startAt = 1_700_000_000_000): Harness {
  const store = new InMemoryOutboxStore(seeds);
  const crm = new InMemoryCrm();
  const records: LogRecord[] = [];
  const log = createSafeLogger((record) => {
    records.push(record);
  });
  let clock = startAt;
  return {
    store,
    crm,
    records,
    log,
    now: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

/** Seeds for `count` rows, all due immediately. */
export function dueSeeds(count: number, overrides: Partial<Enquiry> = {}): OutboxSeed[] {
  const seeds: OutboxSeed[] = [];
  for (let index = 0; index < count; index += 1) {
    seeds.push({ enquiry: makeEnquiry(overrides) });
  }
  return seeds;
}
