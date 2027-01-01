import { createSafeLogger, type LogRecord } from "../src/log.ts";
import { InMemoryCrm } from "../src/crm.ts";
import { InMemoryOutboxStore, type OutboxSeed } from "../src/store.ts";
import type { Enquiry } from "../src/types.ts";

/**
 * Fictional data only.
 *
 * `example.invalid` is reserved by RFC 2606 and can never resolve, so a stray
 * request built from these fixtures cannot reach a real mailbox.
 */
export const FICTIONAL_EMAIL = "qa+outbox@example.invalid";
export const FICTIONAL_BRIEF = "Automated outbox qualification brief. Fictional only.";

/** Deterministic UUID v4-shaped receipt, so failures are reproducible. */
export function makeReceipt(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

export function makeEnquiry(index: number, overrides: Partial<Enquiry> = {}): Enquiry {
  return {
    receipt: overrides.receipt ?? makeReceipt(index),
    requestId: overrides.requestId ?? makeReceipt(index + 9000),
    product: overrides.product ?? "appforge",
    email: overrides.email ?? FICTIONAL_EMAIL,
    brief: overrides.brief ?? FICTIONAL_BRIEF,
    replyConsent: overrides.replyConsent ?? true,
    marketingConsent: overrides.marketingConsent ?? false,
    receivedAt: overrides.receivedAt ?? Date.UTC(2027, 0, 1),
  };
}

export type Harness = {
  readonly store: InMemoryOutboxStore;
  readonly crm: InMemoryCrm;
  readonly logs: LogRecord[];
  readonly now: () => number;
  readonly advance: (ms: number) => void;
  readonly log: ReturnType<typeof createSafeLogger>;
};

export function harness(
  seeds: readonly OutboxSeed[],
  options: { readonly latency?: boolean } = {},
): Harness {
  let clock = Date.UTC(2027, 0, 1, 0, 0, 0);
  const logs: LogRecord[] = [];
  return {
    store: new InMemoryOutboxStore(seeds, options),
    crm: new InMemoryCrm(),
    logs,
    now: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
    log: createSafeLogger((record) => {
      logs.push(record);
    }),
  };
}

/** Seeds `count` due enquiries, one per index. */
export function dueSeeds(count: number): OutboxSeed[] {
  return Array.from({ length: count }, (_, index) => ({ enquiry: makeEnquiry(index + 1) }));
}
