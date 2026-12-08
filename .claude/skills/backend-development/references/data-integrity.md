# Data integrity and concurrency

Ask for every write: can two requests interleave between a read and the write that depends on it? Can this request be retried? If yes, the write itself must enforce the rule.

## Choosing the mechanism

Prefer, in order:

1. A single atomic statement: unique constraint, upsert, `INSERT ... ON CONFLICT ... RETURNING`, atomic `INCR`. No transaction needed around one statement.
2. A conditional write: the guard lives in the `WHERE` clause and the affected-row count decides the outcome.
3. A transaction: ≥2 writes must succeed or fail together.
4. Optimistic locking (`version`/`updatedAt` checked on write) when conflicts are rare and a retry is acceptable.
5. Pessimistic locking (`SELECT ... FOR UPDATE`, advisory locks) only when a conflict must be prevented, not just detected.

## Conditional writes

Put authorization and state guards in the write and return a named outcome:

```ts
const { count } = await tx.list.updateMany({ where: { id: listId, ownerId: fromUserId }, data: { ownerId: toUserId } });
if (count === 0) {
  return 'not_current_owner';
}
```

The use case maps the outcome to a domain error. A prior read is still useful for a precise error message, but it is never the only guard.

## Idempotent creates

For creates a client can retry (timeouts, offline queues, double submits):

1. The client sends its own id (UUID). The schema validates it.
2. Read by id. Same owner → return the existing record with `created: false`. Other owner → conflict error.
3. Otherwise create. The adapter catches the unique violation and returns `'id_taken'`.
4. On `'id_taken'`, recover from the lost race: re-read scoped to the owner; found → `created: false`; not found → conflict.
5. Presentation answers 201 for `created: true`, 200 for a replay.

Retries never re-run side effects: emit them only on `created: true`.

## Limits and counters

A count-then-create limit (`countOwned >= MAX`) is a soft limit that two concurrent requests can exceed by one. Accept it explicitly when overshoot is harmless; enforce it with a constraint, lock, or atomic counter when it is not.

## Race conditions

Fix races with an atomic primitive first (upsert, unique constraint, `INCR` + conditional expiry in one script). Reach for an explicit lock only when no primitive expresses the operation.

## Idempotency of external effects

Anything triggered by something that retries (webhooks, client resubmits) and causing an external effect that must not repeat (charging, sending a payment notice) needs a natural idempotent write keyed by the operation's identity, or a stored idempotency key checked before the effect.

## Retries and backoff

Retry only transient infrastructure failures (timeout, connection reset), never business rejections. Use exponential backoff with a cap, and a cooldown window after failure so a down dependency is not hammered on every request.

## Background work

Work that must not delay the response (notifications, recalculations, analytics):

- Call a port (`TotalsRecalculator.schedule(...)`) that returns `void`; its adapter submits the task to a shared `BackgroundRunner` port.
- The in-process runner defers the task (`setImmediate`), catches and logs every failure with a structured event, and never lets it reach the response.
- Schedule only after the primary write succeeded.
- In-process work is lost on crash or deploy. When losing a task is a correctness problem, swap the runner adapter for a durable queue without touching call sites.
- Test it with a recording adapter that stores scheduled calls and assert on them.

## Outbox

Needed only when one operation must atomically change state and reliably trigger an external effect that survives a crash between the two. Write the intent as a row in the same transaction, dispatch asynchronously, mark it sent. Skip it for best-effort effects; a call after commit is simpler.

## Schema changes

- Change the schema file and generate migrations with the ORM's migration command; never hand-write migration files or timestamps.
- Ask before any command that resets a local database.
- If something cannot be expressed in the schema (check constraints, partial indexes), raise it with the user instead of improvising SQL.
- Add an index in the same migration as any new filter or sort on a growing table (`performance.md#indexing`).
- Treat changes to existing stored data or persisted formats as high risk (`feature-workflow.md#4-classify-risk`).
