# Performance and scalability

Apply this gate whenever a change touches a query over a table that grows
with usage (users, transactions, payments, notifications), or returns a
list to a client. A migration script or an admin job over a small,
bounded table doesn't need this scrutiny — judgment over reflex (Hard
Rule 0), not a checklist run on everything.

## N+1 queries

Never loop over a list and call the repository/ORM once per item to fetch
a related record. If you need `payment.subscription` for 50 payments,
that's one `findMany` with `include: { subscription: true }`, not 50
`findUnique` calls inside a `.map()`/`for`. The symptom is a repository
call sitting inside any loop body that iterates over a previous query's
result — that's always worth a second look.

## Projection: fetch only what the caller reads

`select`/`include` narrow to exactly what the use case needs.
`PrismaBillingPaymentRepository.findStatus` selects `{ status: true }`
because that's all its caller reads; `findWithSubscription` includes
`subscription` because that caller needs it. Don't default every new
query to including every relation "in case it's useful later" — an unused
`include` is a YAGNI violation that also costs a join on every call.

## Pagination

Any list endpoint returns a bounded page, never the full table. This repo
already has the convention: cursor + limit
(`ListTransactionsInput.cursor`/`limit`), not page/offset — see
`api-contract-design.md#pagination-convention` for why new endpoints
should match it instead of introducing a second style. Offset pagination
degrades on large tables (the DB still scans and discards every skipped
row); cursor pagination doesn't.

## Indexing

A `where`/`orderBy` on a column with no index becomes a sequential scan
once the table is large enough. Before shipping a new filter on an
existing model, check `schema.prisma` for a matching `@@index` — add one
in the same migration (`prisma migrate dev --name`, never hand-written,
per the project's migration convention) if the filtered/sorted column
isn't already covered by one.

## Caching

Cache only a value that's read far more often than it changes, on a path
hot enough to matter — `feature-flag`'s resolver caching definitions via
`KvService`/`withStore` is the pattern: read-heavy, changes rarely,
cheap to invalidate on write. A cache needs an explicit invalidation path
(write-through or TTL) or it just becomes a second source of truth that
drifts. Never cache a value gated by authorization at a layer that
bypasses the authz check on the next read.

## Connection/resource pooling

`PrismaService` already pools connections — this is not a per-feature
decision. Flag it only if new code opens its own client/connection
per-request instead of reusing the injected service (a Redis client, an
HTTP client with no keep-alive, a second Prisma instance).
