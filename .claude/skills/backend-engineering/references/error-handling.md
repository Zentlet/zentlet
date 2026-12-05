# Error handling and layering

Errors are mapped once per layer, inward out. Never let a raw
infrastructure error (a Prisma error, a Redis exception) reach Presentation
unmapped — the caller gets a stack trace from a library they've never heard
of instead of a meaningful response.

| Layer | Throws/catches | Shape |
|---|---|---|
| Domain | Typed domain errors (business rule violations) | Plain error classes, no HTTP knowledge — e.g. `auth.errors.ts` |
| Application | Catches domain errors, may add orchestration failures (use case can't complete) | Still framework-free |
| Infrastructure | Catches provider/DB/network errors | Either maps to a domain error the caller expects, or logs and returns a safe fallback (see `RateLimitService.hitDatabase`'s catch: logs, returns `{ allowed: true, count: 0 }` instead of throwing) |
| Presentation | Maps everything to an HTTP response | `HttpException`/`ForbiddenException` with a stable `{ code, message }` body |

## Status mapping

- Domain validation failure → 400
- Not authenticated → 401
- Authenticated but not allowed (guard rejection) → 403
- Rate limited → 429 (+ `Retry-After` header — see `BaseRateLimitGuard`)
- Not found → 404
- Unexpected/infrastructure failure that reached Presentation unmapped →
  500, and treat that as a bug: something should have mapped it earlier

## Fail-open vs fail-closed

When an external dependency is down, decide explicitly which way to fail —
don't let the decision default by accident:

- **Fail-open** (let the request through, log loudly): acceptable when
  blocking it entirely would be worse than the risk of letting it through
  degraded — e.g. `RateLimitService` lets requests through uncounted if
  neither backend answers, because blocking all sign-ups/sign-ins because
  Redis and Postgres are both down is worse than temporarily unlimited
  attempts.
- **Fail-closed** (reject): required when the dependency *is* the security
  control — e.g. a captcha/auth verification that can't reach its provider
  must reject, not silently let everyone through.
