# Flagship CRM outbox worker

Reliable delivery of a recorded enquiry to the CRM, from `flagship.outbox`.

The intake (`platform/flagship/server/api.ts`) already commits the enquiry and
its outbox row in one transaction via `flagship.accept_lead`, and answers `202`
with a receipt. This module is the other half: it takes those committed rows and
gets them to the CRM, exactly once per receipt, without losing one when a worker
dies.

## Why an outbox

The intake must not call the CRM inline. If it did, a CRM outage would either
reject a valid enquiry or force the site to claim receipt it cannot prove. The
outbox decouples the two: the enquiry is durable the moment the transaction
commits, and delivery becomes a retryable background concern.

The cost is that delivery is **at-least-once**. That is the right trade for a
lead pipeline — a duplicate contact is recoverable, a lost enquiry is not — and
the duplicate is collapsed by the CRM upserting on `receipt`.

## Schema it is written against

Confirmed, unchanged:

```
flagship.enquiries(receipt uuid pk, request_id uuid unique, product, email,
                   brief, reply_consent, marketing_consent, received_at)
flagship.outbox(receipt uuid pk -> enquiries, state pending|processing|sent|failed,
                attempts int, available_at timestamptz)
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

```bash
docker run --rm -d -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=flagship_test postgres:16

node --test platform/flagship/outbox/test/integration.test.ts
```

Point it elsewhere with `OUTBOX_TEST_DATABASE_URL`. Two rails refuse anything
unsafe, and both are tested:

- the host must be loopback (`127.0.0.1`, `localhost`, `::1`);
- the database name must end in `_test`.

The driver is loaded with `createRequire` resolved against
`platform/flagship/server/package.json`, so it uses the `pg` the server package
already depends on. This module adds no dependency of its own. When `pg` or the
database is unavailable the suite **skips with a reason** rather than failing, so
a machine without Postgres does not look like a regression.

The suite creates its own `flagship` schema and drops/recreates both tables, so
it needs a disposable database, not a shared one.

## Wiring it into the server

`PgOutboxStore` takes a `query` function, so it adds no dependency:

```ts
import { Pool } from "pg";
import { PgOutboxStore } from "./outbox/src/pg.ts";
import { runOutboxBatch } from "./outbox/src/worker.ts";
import { createSafeLogger } from "./outbox/src/log.ts";

const pool = new Pool({ connectionString: process.env["DATABASE_URL"] });
const store = new PgOutboxStore((text, params) => pool.query(text, params as unknown[]));

setInterval(() => {
  void runOutboxBatch({
    store,
    crm,
    log: createSafeLogger((record) => console.log(JSON.stringify(record))),
    now: Date.now,
  });
}, 5_000);
```

Run more than one process and the `SKIP LOCKED` claim keeps them apart.

## What is verified, and what is not

**Verified by the unit suites** — 42 tests, executed with no database:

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
- a row without reply consent is never delivered and is marked `failed`
- the `uuid[]` cast round-trips every receipt
- no visitor data reaches the log during a real pass

**Not verified here:**

- **No real CRM.** `InMemoryCrm` and `SimulatedCrm` are the only gateways used.
  Whether the real CRM honours `receipt` as an idempotency key is a property of
  that system and must be confirmed before relying on it.
- **No type check.** The workspace blocks manual `tsc`. `tsconfig.json` states
  the intent (`strict`, `erasableSyntaxOnly`, `exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`, `verbatimModuleSyntax`) but that is a claim, not a
  measurement.
- **No scheduler.** Nothing here decides how often to run, how many workers to
  run, or how to alert when rows sit in `failed`. Those are operational
  decisions for the owner.
- **The integration DDL is a fixture, not the migration.** It mirrors the
  confirmed columns but omits the production `CHECK (reply_consent)` so the
  consent gate can be exercised. Production keeps the constraint, which makes
  that gate defence-in-depth.
