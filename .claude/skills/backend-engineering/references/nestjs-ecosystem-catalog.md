# NestJS ecosystem catalog

First-party NestJS packages worth knowing about, with the real need in this
repo each one would address — not the tutorial's cat-food-store example.
Before reaching for any of these, re-check the "Current status" line: the
codebase may have moved since this was written.

Verify a package still exists and its current major before installing:
`npm view <pkg> version`.

## `@nestjs/terminus` — health checks

Liveness/readiness endpoints for orchestrators (Kubernetes, load balancers).

**Current status: implemented** (`src/health`). Was a clear gap: no
`/health` endpoint existed before.

Install: `npm i --save @nestjs/terminus`
Docs: https://docs.nestjs.com/recipes/terminus

## `@nestjs/resilience` — retry, timeout, circuit breaker, bulkhead, fallback

Decorators for controllers/handlers that call unreliable external systems.
A global interceptor maps failures to the right HTTP status (504 timeout,
503 circuit-open with `Retry-After`).

**Current status: implemented**, scoped to the 3 outbound clients that had
no protection: `modules/billing/infrastructure/mercadopago/mercadopago.provider.ts`,
`modules/whatsapp/infrastructure/messenger/whatsapp-cloud.messenger.ts`,
`shared/infrastructure/email/resend-email-sender.ts`.

Install: `npm i --save @nestjs/resilience`
Docs: https://docs.nestjs.com/reliability/resilience

## `@nestjs/locks` — distributed locks, one-instance jobs, leader election

`@OnOneInstance()` / `@WithoutOverlapping()` decorators on `@Cron()` jobs,
plus a raw lock API with fencing tokens.

**Current status: infra registered, no consumer yet.** `grep -r '@Cron(\|@Interval('
apps/api/src` found zero scheduled jobs in this codebase (checked 2026-12-05).
The duplicate-execution problem this solves doesn't exist today. Implemented
anyway per explicit request, with a Prisma-backed `LockStore`; reach for its
decorators the day a `@Cron()`/`@Interval()` job is added that must run on
exactly one instance.

Install: `npm i --save @nestjs/locks`
Docs: https://docs.nestjs.com/reliability/distributed-locks

## `@nestjs/outbox` — transactional outbox

Saves an event in the same DB transaction as the row it describes, then
relays it with retries. Removes the dual-write problem of emitting an event
from memory (`EventEmitter2`, a message broker client) right after a commit.

**Current status: not implemented, not catalogued with evidence yet.** No
dual-write failure has been identified in this codebase. Candidate once a
write needs to reliably trigger something outside its own transaction (e.g.
a transaction write that must reliably recalculate a budget or fire a
notification even across a crash). Needs a `fromPrisma()` executor (this
repo is on Prisma, not Drizzle/TypeORM).

Install: `npm i --save @nestjs/outbox`
Docs: https://docs.nestjs.com/reliability/outbox

## `@nestjs/workflows` — durable multi-step workflows

Runs a process as one async method whose steps and waits survive restarts
(journaled in the DB). For processes spanning hours/days with external
waits (webhooks, timers) that must resume after a crash — bigger than a
delayed job, smaller than a saga.

**Current status: not implemented.** Candidate: the MercadoPago subscription
lifecycle (charge → wait for webhook → retry/cancel) if the current
webhook-handler-plus-status-column approach (`modules/billing`) ever proves
insufficient. Don't reach for this without a concrete reliability gap in
that flow — it's a heavier tool than the current approach.

Install: `npm i --save @nestjs/workflows`
Docs: https://docs.nestjs.com/reliability/workflows

## `@nestjs/event-emitter` — in-process pub/sub

`EventEmitter2` wrapper: `@OnEvent()` listeners, no persistence, no
cross-process delivery. Decouples "X happened" from "do Y about it" within
one process.

**Current status: not implemented.** Modules currently call each other's
services directly. Candidate if a write needs multiple independent
reactions (e.g. a transaction write triggering budget recalculation,
a notification, and an analytics update) and the direct-call chain gets
unwieldy. Lower-stakes than Outbox: events are lost on crash/restart, so
don't use this where that loss matters — that's what Outbox is for.

Install: `npm i --save @nestjs/event-emitter`
Docs: https://docs.nestjs.com/application/events

## `@nestjs/bullmq` — Redis-backed job queues

Durable background jobs: retries, backoff, concurrency limits, delayed/
repeatable jobs, survives restarts (jobs live in Redis, not process memory).

**Current status: not implemented — but note the existing gap.**
`shared/infrastructure/background/in-process-background-runner.ts` is the
current background-task mechanism: `setImmediate()` + catch-and-log, no
persistence, no retry, **lost on crash or restart**, doesn't survive a
deploy. That's fine for non-critical fire-and-forget work; it is a real gap
the day a background task's reliability starts to matter (e.g. anything
that must not silently vanish on a redeploy). BullMQ needs Redis — this repo
already has one (`shared/infrastructure/kv`), reused by rate limiting.

Install: `npm i --save @nestjs/bullmq bullmq ioredis`
Docs: https://docs.nestjs.com/application/queues

## `@nestjs/mail` — templated, escaped HTML email

Mail classes rendered from HTML templates (auto-escaped, shared layouts),
sent through a transport (SMTP, Resend, Postmark, SendGrid, SES), swappable
for an in-memory transport in tests; writes `.eml` files in development.

**Current status: not implemented — note the existing gap.**
`shared/infrastructure/email/resend-email-sender.ts` already sends through
Resend's HTTP API directly, with raw `html`/`text` strings built by the
caller — no templating engine, no auto-escaping of interpolated values, no
shared layout, no dev-mode file preview. Candidate once an email needs a
real template (user name, amounts, links interpolated into HTML) rather
than a short plain message, since hand-built HTML strings risk injection
through unescaped user data (budget/category names, etc.).

Install: `npm i --save @nestjs/mail`
Docs: https://docs.nestjs.com/application/mail

## `@nestjs/storage` — disks for local/S3/R2 file storage

One API (`put`/`get`/`list`/`delete`, public and signed URLs) over a local
disk, S3-compatible storage, or an in-memory disk for tests. Content-type
detection from file bytes (not the client's claimed MIME type), atomic
writes, presigned direct-upload URLs.

**Current status: not implemented.** No file upload code exists in this
codebase today (checked 2026-12-05). Candidate if/when the product needs
user-uploaded files (receipt photos on a transaction, an avatar, a CSV
import, an exported report) that must survive a redeploy and work across
multiple API instances — a local disk doesn't.

Install: `npm i --save @nestjs/storage @nestjs/config`
Docs: https://docs.nestjs.com/application/file-storage
