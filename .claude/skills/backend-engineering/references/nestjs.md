# NestJS mechanisms — responsibility and layer

Don't confuse a framework mechanism with a domain concept. None of these
hold business rules themselves — they wire presentation to application.

| Mechanism | Responsibility | Architectural layer | Repo example |
|---|---|---|---|
| **Module** (`@Module`) | DI wiring boundary: declares providers/imports/exports | Cuts across layers (it's composition, not a layer) | `auth.module.ts` |
| **Provider** | Anything injectable: service, repository adapter, use case | Application or Infrastructure, depending on what it does | `RateLimitService` (infra) |
| **Guard** | Decides if a request may proceed (authN/authZ/abuse checks) | Presentation | `CaptchaGuard`, `BaseRateLimitGuard` |
| **Interceptor** | Wraps the handler: transforms the response, measures, caches | Presentation | — |
| **Pipe** | Validates/transforms the raw input shape before the handler sees it | Presentation | zod schemas on DTOs |
| **Exception Filter** | Maps a thrown error to an HTTP response shape | Presentation (see `references/error-handling.md`) | — |
| **Middleware** | Runs before routing even resolves (Express-level) | Presentation, outermost | — |
| **Decorator** (custom) | Attaches metadata (`SetMetadata`) or extracts a param | Presentation | `@RateLimit()`, `@RequireCaptcha()` |
| **Custom Provider** (`useFactory`/`useValue`/`useClass`) | Controls how a provider is constructed (config-dependent, conditional) | Infrastructure wiring | — |
| **Lifecycle hook** (`OnModuleInit`, etc.) | Runs at app/module boot — connect, warm cache, schedule | Infrastructure | — |

## Request lifecycle

Order of execution: Middleware → Guard → Interceptor (before) → Pipe →
Handler → Interceptor (after) → Exception Filter (on throw).

- **Guard**: "can this request continue at all?" — auth, rate limiting,
  captcha. Throws/returns false to stop it before any handler code runs.
  Read its metadata with `reflector.getAllAndOverride(KEY, [handler,
  class])`, not `.get(KEY, handler)` — `.get` only sees method-level
  metadata; if the decorator is ever moved to the controller class instead
  (apply to every method), `.get` silently stops seeing it. Cheap defense,
  no real downside, do it by default on any Reflector-based guard.
- **Pipe**: "is this input shaped correctly?" — parsing, format validation.
  Not business validation (an email's *format* is a Pipe's job; whether
  that email may sign up again is a domain/application decision).
- **Interceptor**: wraps around the handler without deciding whether it
  runs — reshape the response, add timing/logging, cache a result.
- **Controller**: orchestration only. It calls one use case and maps the
  result to an HTTP response — it never contains the business rule itself.

If you're tempted to put a business rule inside a controller method body
beyond "call the use case, map the result", that rule belongs in
`application/` or `domain/` instead.

## Providers

- **Pure function** (no `@Injectable()`): no state, no DI needed. Prefer
  this for a calculation with no I/O.
- **Injectable service**: needs DI — talks to DB/HTTP/config, or needs to
  be swapped in tests.
- **Abstraction over a service**: only once that service has ≥2 real
  implementations — see `architecture.md#dependencies`.

## Testing NestJS components

- A guard/service with few collaborators: construct it by hand with fakes
  (see `rate-limit.service.spec.ts`) — no `TestingModule` needed.
- Request-lifecycle behavior (which guard/pipe fires, response shape,
  status codes): build the real app and hit it with `supertest`
  (`abuse-protection.spec.ts`) — this is also how business rules should be
  asserted, through the actual HTTP behavior, not by calling internal
  methods. See `references/testing.md`.
