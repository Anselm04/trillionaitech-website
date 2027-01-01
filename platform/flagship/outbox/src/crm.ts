import type { Enquiry } from "./types.ts";

/**
 * One contact record, as the CRM receives it.
 *
 * `receipt` is the idempotency key. The CRM must upsert on it, so a retry after
 * a crash updates the same contact instead of creating a second one.
 *
 * The two consents travel as separate booleans and are never merged:
 * `replyConsent` is permission to answer *this* enquiry, `marketingConsent` is
 * the optional opt-in. A record that cannot tell them apart cannot honour
 * either.
 */
export type CrmContact = {
  readonly receipt: string;
  readonly product: string;
  readonly email: string;
  readonly brief: string;
  readonly replyConsent: boolean;
  readonly marketingConsent: boolean;
};

// A custom enquiry record is separate from a contact. Two enquiries from
// the same address must retain their own briefs and permission boundaries.
export type CrmReceipt =
  | { readonly contactId: string }
  | { readonly recordId: string; readonly receipt: string };

export type CrmGateway = {
  upsertContact(contact: CrmContact): Promise<CrmReceipt>;
};

/** Map a stored enquiry onto the payload the CRM receives. */
export function toCrmContact(enquiry: Enquiry): CrmContact {
  return {
    receipt: enquiry.receipt,
    product: enquiry.product,
    email: enquiry.email,
    brief: enquiry.brief,
    replyConsent: enquiry.replyConsent,
    marketingConsent: enquiry.marketingConsent,
  };
}

/**
 * In-memory CRM stand-in. Records every attempt, honours the receipt
 * idempotency key, and can be told to fail the next N calls.
 *
 * This is the only CRM the tests ever touch. Nothing here makes a network call.
 */
export class InMemoryCrm implements CrmGateway {
  #byReceipt = new Map<string, { contactId: string; contact: CrmContact }>();
  #attempts: CrmContact[] = [];
  #failures = 0;
  #nextId = 1;

  /** Fail the next `count` calls, as an unreachable destination would. */
  failNext(count: number): void {
    this.#failures += count;
  }

  /** Every call the worker made, including the ones that failed. */
  get attempts(): readonly CrmContact[] {
    return this.#attempts;
  }

  /** Distinct contacts, i.e. what the CRM would actually hold. */
  get contacts(): readonly CrmContact[] {
    return [...this.#byReceipt.values()].map((entry) => entry.contact);
  }

  async upsertContact(contact: CrmContact): Promise<CrmReceipt> {
    this.#attempts.push(contact);
    if (this.#failures > 0) {
      this.#failures -= 1;
      throw new Error("crm_unavailable");
    }
    const existing = this.#byReceipt.get(contact.receipt);
    if (existing) return { contactId: existing.contactId };
    const contactId = `contact_${this.#nextId}`;
    this.#nextId += 1;
    this.#byReceipt.set(contact.receipt, { contactId, contact });
    return { contactId };
  }
}
