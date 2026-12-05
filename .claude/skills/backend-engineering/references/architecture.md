# Clean/Hexagonal Architecture — this repo's convention

`apps/api/src/modules/<module>/` already uses this layout. Follow it; don't
invent a different one per module.

| Layer | Owns | Never imports | Example in this repo |
|---|---|---|---|
| `domain/` | Business rules, invariants, typed domain errors, ports (abstract classes/interfaces the domain needs) | application, infrastructure, presentation, any framework (`@nestjs/*`, `express`, `prisma`) | `domain/auth.errors.ts`, `domain/captcha/captcha-verifier.ts` |
| `application/` | Use cases: orchestrate domain + ports, no HTTP/framework types | infrastructure, presentation | `application/use-cases/*` |
| `infrastructure/` | Implements domain ports against real tech (DB, Redis, email, OAuth) | presentation | `shared/infrastructure/rate-limit/*` |
| `presentation/` | HTTP wiring: controllers, guards, decorators, DTO/schema validation | — (outermost) | `presentation/http/*`, `presentation/guard/*` |

**Dependency rule**: dependencies point inward only — presentation →
application → domain. Infrastructure depends on domain (it implements the
domain's ports) but nothing depends on infrastructure's concrete classes
from inside domain or application. Presentation *may* depend on an
infrastructure concrete class directly when that code is itself
framework/transport glue, not business logic — see `#dependencies`.

## Duplication

Two occurrences of the same logic are **not** automatically a shared
abstraction. Order of escalation:

1. **Extract a function.** Covers almost every real duplication.
2. **Composition.** The shared part and the varying parts can change
   independently, or the "shared" part is actually two unrelated things
   that happen to look alike today.
3. **Inheritance / Template Method.** Only when: the algorithm is the same,
   there is exactly one point of variation, and a third variant is a near-
   certain next step — not merely possible in theory.

This repo's own `BaseRateLimitGuard` (step 3) has only two concrete
subclasses today. It's justified because the rate-limit rule already
carries a `byEmail` flag anticipating more dimensions, not because "two
classes share code" alone. Don't cite it as proof that two occurrences
always earn inheritance — that's the one judgment call it required, not a
law. See `references/example-refactor.md`.

## Dependencies

An interface/port is earned by one of:

- A **second real implementation** exists or is concretely planned (not
  "might need one someday").
- A **test double** must replace the real dependency in tests, and
  constructing the real one is expensive/impossible there.
- The dependency **crosses a module or bounded-context boundary** — the
  consumer must not depend on the producer's internal concrete classes.

Otherwise depend on the concrete class. `BaseRateLimitGuard` depends
directly on `RateLimitService` (no port): guards are presentation-layer
framework glue, not domain logic; `RateLimitService` already is the one
abstraction boundary that matters (it hides Redis vs Postgres internally).
A port on top of it would have one implementation and no second one
planned — ceremony, not DIP.

## Folder organization

A layer folder (`domain/`, `infrastructure/`, sometimes `application/use-cases/`)
starts flat. Split it into sub-concept subfolders only when you can name
the concrete problem flatness causes here — never "to organize" by itself,
and never for a single file.

**Split when ALL of these hold:**

- The folder has **≥2 distinct sub-concepts**, each already made of
  **≥2 related files** (e.g. an entity + its repository port, or an
  entity + its own error types). One file alone never justifies its own
  folder — that's ceremony, not organization.
- The sub-concepts don't share most of their imports/types with each
  other — if they did, splitting them hides the coupling instead of
  clarifying it.
- Finding "where does X live" by filename prefix is already failing, or
  about to: usually the moment a 3rd or 4th sub-concept lands flat in the
  same folder.

**Stay flat when:**

- The folder is one cohesive concept with a handful of files
  (`entity.ts`, `entity.repository.ts`, `entity.errors.ts`) — nothing to
  disambiguate, a subfolder would just add a path segment.
- Files are genuinely shared across every sub-concept in the folder (e.g.
  a `billing.types.ts` every sibling imports) — these stay at the
  layer's root even after sibling concepts get their own subfolders.

**Precedents in this repo:**

- `auth/domain/{account,credentials,consent}/` — 3 sub-concepts, each
  with its own entity + port + errors, near-zero shared imports between
  them. A clean split.
- `billing/domain/{billing-provider,subscription,billing-payment,billing-event}/`
  — 4 sub-concepts, 2 files each (entity + repository port);
  `billing.types.ts` stayed flat at `domain/` root because every
  sub-concept imports it — moving it into one of the four folders would
  have been arbitrary.
- `category/domain/` — one entity, one repository, no second sub-concept
  waiting to happen. Stays flat; splitting it would be a folder for a
  folder's sake.

Apply the same test to `infrastructure/`: this repo's `billing/infrastructure/`
splits into `prisma/`, `in-memory/`, `fake/` — that's not sub-concept
splitting, it's splitting by **implementation strategy**, justified because
each strategy has several adapters and the three strategies are never used
together.

## Constants

- **Local** (stays a file-local `const`): exactly one consumer.
- **Module-shared** (`<module>.constants.ts`): ≥2 consumers inside the same
  module, or 2 consumers that form a contract that must stay in sync (e.g.
  a header name both a guard and its controller read).
- **Cross-app-shared**: the same literal is duplicated across independently
  deployed apps (e.g. `apps/web` and `apps/api` each hardcoding
  `x-legal-consent`). This is a real risk already present in this repo —
  flag it; don't silently "fix" it by copying one app's value into the
  other without confirming which app owns the contract.

## Communication

- **Public contract call**: the caller needs the result synchronously to
  continue, same process. Call the other module's exported service/port —
  never reach into its `domain/` or `infrastructure/` internals directly.
- **Domain event**: the effect is asynchronous, has multiple potential
  listeners, or must not block/couple the emitter to who reacts. Don't
  introduce an event bus for a single synchronous caller — that's
  `architecture.md`'s own YAGNI case.

## Circular dependencies

A cycle between modules means the boundary is wrong, not that you need a
forwarding layer. Prefer extracting the shared concept into the module that
should actually own it (often the one both already depend on
conceptually) over `forwardRef()` as a default fix.

## NestJS module vs DDD bounded context

A `@Module()` is a **dependency-injection wiring boundary** — a framework
concern. A bounded context is a **language/business boundary** — where a
term like "account" means one specific thing. One NestJS module can (and
often should) contain an entire bounded context with several use cases;
don't split a module per entity or per use case just because you can.
