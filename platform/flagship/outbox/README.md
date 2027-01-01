# Flagship CRM outbox worker

Reliable delivery of a recorded enquiry to the CRM, from `flagship.outbox`.

The intake (`platform/flagship/server/api.ts`) already commits the enquiry and
its outbox row in one transaction via `flagship.accept_lead`, and answers `202`
with a receipt. This module is the other half: it takes those committed rows and
gets them to the CRM, using the receipt as an idempotency key. The worker accepts a nonblank contact ID from legacy gateways. Enquiry record
gateways must return a record ID and the exact receipt of the claimed job.

## Why an outbox

The intake must not call the CRM inline. If it did, a CRM outage would either
reject a valid enquiry or force the site to claim receipt it cannot prove. The
outbox decouples the two: the enquiry is durable the moment the transaction
commits, and delivery becomes a retryable background concern.

The cost is that delivery is **at-least-once**. That is the right trade for a
lead pipeline — a duplicate contact is recoverable, a lost enquiry is not — and
the duplicate is collapsed by the CRM upserting on `receipt`.

## Schema it is written against

The current [server schema](../server/schema.sql) includes a durable alert flag.

```
flagship.enquiries(receipt uuid pk, request_id uuid unique, product, email,
                   brief, reply_consent, marketing_consent, received_at)
flagship.outbox(receipt uuid pk -> enquiries, state pending|processing|sent|failed,
                attempts int, available_at timestamptz, alert_pending boolean)
```

There is no lease column, so `available_at` carries two meanings disambiguated by
`state`:

| state        | meaning of `available_at`          |
| ------------ | ---------------------------------- |
| `pending`    | earliest time this row may be claimed (retry backoff) |
| `processing` | lease deadline; reclaimable once passed |

## How the guarantees are met

| Requirement | Mechanism |
| --- | --- |
| Concurrent claims | `FOR UPDATE SKIP LOCKED` in `claimDue` — N workers take N disjoint sets |
| Bounded retries | `attempts` increments on claim; `markRetry` flips to `failed` at `attempts >= maxAttempts` |
| Backoff | `backoffDelayMs` — exponential, clamped twice to `maxDelayMs`, jittered |
| Lease recovery | `recoverExpiredLeases` returns `processing` rows past their deadline to `pending` |
| Stale completion fencing | every completion statement matches `state='processing' AND attempts=$2`; a worker that lost its lease updates nothing |
| Receipt idempotency | `receipt` is the CRM idempotency key; a replay upserts the same contact |
| Consent enforcement | `reply_consent !== true` → never delivered, marked `failed`; marketing consent is never consulted as permission |
| No PII in logs | the worker builds records from an allowlist and `createSafeLogger` re-checks every field |

## Files

```
src/types.ts    domain types mirroring the schema
src/sql.ts      the exact statements — the reusable half for a Postgres adapter
src/store.ts    OutboxStore contract + InMemoryOutboxStore (tests)
src/pg.ts       PgOutboxStore, wired to an injected query function
src/crm.ts      CrmGateway contract + InMemoryCrm (tests)
src/log.ts      allowlisted, redacting logger
src/worker.ts   runOutboxBatch / drainOutbox / backoffDelayMs
test/           node:test suites
```

## Running the unit suites

No dependencies, no build step, no database. Node's native type stripping runs
the TypeScript directly.

```bash
# Node 24, or Node 22.18+ (type stripping on by default)
node --test platform/flagship/outbox/test/*.test.ts

# Node 22.6 – 22.17
node --experimental-strip-types --test platform/flagship/outbox/test/*.test.ts
```

## Running the integration suite

`test/integration.test.ts` executes the real SQL against a real PostgreSQL. It
is the only place `FOR UPDATE SKIP LOCKED`, the `CASE` in `markRetry` and the
`uuid[]` cast are actually measured.

The outbox CI job loads the server schema in a disposable PostgreSQL database on 127.0.0.1, then creates a per-run marker. Integration tests require explicit opt-in and the matching token. They clean up only their own fictional receipts. A missing driver or database fails the opted-in run.

## Rehearsing CRM delivery and an internal alert

Run `node --test platform/flagship/outbox/test/notification.test.ts` from
the repository root with Node 22.18 or newer. The offline test uses the real
worker and HighLevel request adapter. Its only destinations are a temporary
SQLite record store and local test Maildir. The outbox integration job repeats
this journey from two committed PostgreSQL enquiries.

The same fictional address submits one product enquiry without marketing
consent and one service enquiry with consent. The test loses the first CRM
reply for each, then loses each internal inbox reply. It reopens both stores
and runs the evidence checker after each pass. The checker must reject missing
alerts. After the second pass the readback can be consistent while both jobs
remain pending. Only the third pass has both acknowledgements. A fresh read
must find the same two records and two notices without duplicates. Nothing
leaves the local test environment. These results cannot verify HighLevel.

### Worker contract

An isolated operator can inject the optional `notifyInternal` function in
`WorkerOptions`. With this option each delivery needs a matching CRM record
acknowledgement before the worker rechecks its lease and requests an alert.
The alert carries only the receipt, subject code, reply consent and marketing
choice. The destination must be a fixed internal inbox, never a visitor.
Return exactly `{ notificationId, receipt }` for a confirmed notice.
Both destinations must durably deduplicate by receipt, including after restart.
A missing or ambiguous response retries the whole job within the attempt limit.
All workers sharing a queue must use the same delivery configuration.

The first alert-enabled claim sets `alert_pending` atomically with its lease.
The flag survives timeouts, retries, lease expiry and restarts. A CRM-only
worker skips these rows, even during recovery. Reconnect an alert-capable
worker to resume them. Only a matching fenced completion after a confirmed
alert clears the flag. A database constraint prevents a row with an outstanding
alert from being marked sent. Failed rows still require operator review.

For an approved upgrade, pause workers, apply the idempotent schema change,
then upgrade all workers before resuming. A CRM-only role needs SELECT on
`alert_pending`. Workers confirming alerts also need UPDATE on that column.
Old rows start with the flag off. Check historical records and the inbox
independently, since the migration cannot infer a missing notification.
Use alert-capable workers for every new claim on a queue requiring notices.

With alerts enabled, `batchSize` bounds the number of distinct receipts per
pass. Only the next job is leased, so earlier CRM or inbox calls cannot use
up a waiting enquiry's lease and retry budget. The locked claim excludes all
receipts already claimed in that pass, including retries now due. A later
pass may retry them normally.

Without this option the worker still handles CRM-only jobs and accepts
legacy contact acknowledgements. In that mode a sent row cannot establish
inbox delivery. No inbox or provider transport is configured by default.

## HighLevel qualification

The adapter in `src/highlevel.ts` uses the HighLevel custom object record
[upsert contract](https://marketplace.gohighlevel.com/docs/2023-02-21/ghl/objects/upsert-object-record/index.html).
It is disabled by default. No transport, credentials, schema, schedule or
location are provisioned by the website. The database remains authoritative.
The contract needs separate verification with HighLevel in an isolated location.

Use an isolated location with outbound messages and automations suppressed.
Check that the location supports record upsert, that the token is restricted to
that location with `objects/record.write`, and that the object is configured
with a unique text field named `receipt`. Other fields must not be unique.
The other text properties are `subject`, `email`, `brief`, `reply_consent`
and `marketing_consent`. The brief needs space for 2,000 characters. Each
consent value is explicitly `yes` or `no`. The flags in the constructor
are operator confirmations. The adapter cannot verify account settings itself.

A supervising process can inject an isolated transport and run one pass.
The transport must respect the abort signal and reject redirects. Keep the
location-scoped token on the server. The preview and CI use fictional data
and locally constructed responses only.

```ts
const crm = createHighLevelGateway(verifiedOptions);
const result = await runOutboxBatch({
  store: new PgOutboxStore(query), crm, log: createSafeLogger(sink),
  now: Date.now, batchSize: 1, leaseMs: 60_000,
});
```

Before enabling any persistent worker, verify a retry after a lost response
upserts one record, then send a distinct fictional receipt with the same
address and confirm two separate records. Check that delivery preserves all fields
and triggers no customer notifications or marketing enrolments. A 200 without
the matching record and properties stays unconfirmed. Investigate failed jobs
before replaying.

### Checking two isolated enquiries

Obtain approval for an isolated HighLevel location, scoped readback access and
a test-only internal notification destination before exercising the provider.
Confirm real customer workflows are suppressed. Use fictional data and two
different receipts, one with optional marketing selected and one without it.
Retry each after a lost acknowledgement. No customer should receive a message.
Use an independently queried record list and internal inbox for each receipt.
Include every matching row, including duplicates. Never substitute request
payloads, write responses or unit fixtures for these reads.

From the repository root run `node platform/flagship/outbox/src/check-run.ts`
on Node 24 with sanitized JSON on standard input. Pass an array of two objects,
each with `expected` (ExpectedEnquiry) and `evidence` (QualificationEvidence)
as defined in `src/evidence.ts`. Normalize explicit consent values to booleans.
Do not turn missing fields into false or unread lists into empty lists.
Exclude addresses, message bodies, credentials and personal data. Keep any
inputs outside source control. The checker rejects malformed or oversized
input, conflicting consent, missing observations and reused record IDs.
It prints only a generic summary or fixed refusal codes.

Both the gateway and the checker reject repeated JSON keys in any single
object, including equivalent escape spellings. A later value could otherwise
hide a refusal, a duplicate or an unexpected send. Use only the normalised
boolean names in exports. Mixing them with the provider's consent fields
is ambiguous. Control characters, formatting characters and unpaired
surrogates cannot establish a record or message ID. The gateway also
refuses a failure alongside an echoed record or a different destination
in the response. If a check fails, retain
the original evidence privately, inspect the exporting system and read
the location and inbox again. Do not edit the export to make it pass.

A zero exit confirms consistency of supplied data only. Verify the source,
location, recipient, observation period and suppression settings independently
before recording a provider pass. This command does not transmit anything.

## What is verified, and what is not

**Verified by the unit suites** — executed with no database:

- claiming: due filtering, batch bound, lease exclusivity, fence token minting
- concurrency: four workers over twelve rows, twelve deliveries, no receipt twice
- retries: success on a later attempt, terminal failure at the limit, bounded and
  non-decreasing backoff, no early claim of a future retry
- fencing: lease recovery, live leases untouched, stale `markSent` and
  `markRetry` rejected, and a worker whose lease is stolen mid-flight leaves the
  row to its successor
- idempotency: a replay after a lost completion yields two CRM calls and one
  contact
- consent: no delivery without `reply_consent`, marketing consent is not
  permission, blocked rows are terminal
- logging: no email, domain or brief fragment reaches any record; the redactor
  drops unknown fields and email-shaped values
- SQL contract: `SKIP LOCKED`, the state/attempt fence, the attempt limit, and no
  `DELETE` anywhere
- adapter: parameter order for claim, retry, sent and recovery

**Verified by the integration suite** — against a disposable PostgreSQL:

- two concurrent claimers receive disjoint rows (real `SKIP LOCKED`)
- a live lease is never handed to a second claimer
- a failed delivery is rescheduled, is not claimable before its backoff, and
  succeeds on the next pass with one contact
- the attempt limit produces a terminal `failed` row that is never claimed again
- an expired lease is recovered and the successor completes; the original
  worker's stale `markSent`, `markRetry` and `markFailed` all change nothing
- a duplicate completion of the same attempt is rejected
- a crash before completion leaves the row recoverable, and the attempt limit
  still bounds it
- a full drain leaves no row `pending` or `processing`
- the schema rejects rows without consent before any CRM attempt
- the `uuid[]` cast round-trips every receipt
- no visitor data reaches the log during a real pass

The flagship qualification workflow runs strict TypeScript checks against the worker and tests.

**Not verified here:**

- **No live CRM tests.** HighLevel responses are simulated in the tests.
  Whether the real CRM honours `receipt` as an idempotency key is a property of
  that system and must be confirmed before relying on it.
- **No scheduler.** Nothing here decides how often to run, how many workers to
  run, or how to alert when rows sit in `failed`. Those are operational
  decisions for the owner.
