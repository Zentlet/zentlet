# Data integrity and concurrency

## Transactions and atomicity

Use a DB transaction (`prisma.$transaction`) when ≥2 writes must succeed or
fail together. If one statement already expresses the whole operation
atomically — e.g. `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` — you
don't need `$transaction` wrapped around it; the single statement already
is the atomic unit. This repo's `RateLimitService.hitDatabase` is that
case: one upsert, no transaction needed.

## Row locking

- **Optimistic** (a `version`/`updatedAt` column checked on write): default
  choice when conflicts are rare and you can safely ask the user to retry.
- **Pessimistic** (`SELECT ... FOR UPDATE`, Postgres advisory locks):
  needed when a conflict must be prevented, not just detected — e.g. two
  processes must never both believe they reserved the same slot.

## Race conditions

Ask: "can two requests interleave between a read and the write that
depends on it?" If yes, fix with an atomic DB/store primitive first (an
upsert, `INCR`, a unique constraint) — see `RedisKeyValueStore.increment`'s
Lua script (`INCR` + conditional `PEXPIRE` in one atomic call) as the
pattern. Only reach for an explicit lock when no atomic primitive can
express the operation.

## Idempotency

An operation triggered by something that can retry (a webhook, a client
that resubmits on timeout) needs either: a natural idempotent write (an
upsert keyed by the operation's own identity), or an explicit idempotency
key stored and checked before re-executing the effect. Required for
anything with an external side effect that must not happen twice (charging
a card, sending a payment-triggering webhook).

## Retries and backoff

Retry only transient infrastructure failures (timeout, connection reset) —
never retry a rejection from a business rule (invalid input, insufficient
funds). Use exponential backoff with a cap and a circuit-breaker-style
cooldown so a down dependency isn't hammered — see `KvService`'s
`unavailableUntil` cooldown window as the concrete pattern: on failure, stop
calling the store for a fixed window instead of retrying every request.

## Outbox Pattern

Needed only when one operation must **atomically** (a) change DB state and
(b) reliably trigger an external effect (webhook, email, queued job) that
must survive a crash between the two steps. Write the intent as a row in
the same transaction as the state change, dispatch it asynchronously, mark
it sent. Skip this for effects that are safely re-triggerable or where
losing one isn't a correctness problem (e.g. a best-effort notification) —
a direct call after the transaction commits is simpler and sufficient.
