# When a framework package is worth adding

A package earns installation only by closing a concrete, named gap in the current project, never because its tutorial sounds relevant.

## Gate

1. Name the gap: the failure or missing capability, with evidence (a grep showing the missing piece, an incident, a requirement).
2. Check the lighter alternative already available (an existing port, the DB, an in-process runner).
3. Verify the package exists, its current major, and its maintenance status before installing (`npm view <pkg> version` or the ecosystem's equivalent). Read its current docs; do not install from memory.
4. Put it behind the project's own port when business code would otherwise depend on it.
5. Record the decision (gap, alternative rejected) in the change description.

## Catalog

| Capability | Gap that earns it | Not needed yet when | Lighter alternative | NestJS example (verify first) |
|---|---|---|---|---|
| Health checks | An orchestrator, load balancer, or monitor needs liveness/readiness | Nothing polls the app | A trivial `GET /health` | `@nestjs/terminus` |
| Resilience (retry, timeout, circuit breaker, fallback) | Outbound calls to unreliable providers have no timeout or protection | No outbound calls, or the provider SDK already handles it | Timeout + capped backoff in the adapter | `@nestjs/resilience` |
| Distributed locks / one-instance jobs | Scheduled jobs or critical sections must run on exactly one of several instances | No scheduled jobs, or a single instance | DB conditional write or advisory lock | `@nestjs/locks` |
| Scheduling | Recurring work must run inside the app | An external cron hits a secret-guarded endpoint | Platform cron + bearer-secret guard | `@nestjs/schedule` |
| Transactional outbox | A state change must reliably trigger an external effect across crashes | Effects are best-effort or safely re-triggerable | Call after commit | `@nestjs/outbox` |
| Durable workflows | A process spans hours or days with external waits and must resume after crashes | A webhook handler plus a status column covers it | State machine on a status column | `@nestjs/workflows` |
| In-process events | One write needs several independent reactions and the direct-call chain is unwieldy | One known listener | Direct port call | `@nestjs/event-emitter` |
| Job queues | Background tasks must survive restarts, retry, and respect concurrency limits | Losing a fire-and-forget task is harmless | In-process background runner | `@nestjs/bullmq` |
| Templated email | Emails interpolate user data into HTML (escaping, shared layouts, previews) | Short plain-text messages | Provider HTTP API with escaped text | `@nestjs/mail` or a template engine |
| File storage | Users upload files that must survive deploys and work across instances | No uploads | — | `@nestjs/storage` or an S3-compatible client |
| Throttling | Endpoints need rate limits backed by a shared store | Single instance with in-memory limits is acceptable | Atomic counter in the key-value store | `@nestjs/throttler` |
| Config validation | Env vars must be validated and typed at boot | — (always worth it) | A schema parsed at startup | `@nestjs/config` + a schema library |

Re-check a row before acting on it: the project may already have the capability, or the package landscape may have changed.
