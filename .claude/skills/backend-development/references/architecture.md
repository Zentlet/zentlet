# Architecture — hexagonal modules, judged per case

## Module layout

Every business module uses the same shape. Follow the project's existing layout first; use this one when starting fresh.

```
<module>/
├── <module>.module.ts            wiring only (DI container registration)
├── index.ts                      public surface: the module + use cases other modules may call
├── domain/
│   ├── <entity>.ts               types, constants, invariants (no framework, no ORM)
│   ├── <entity>.errors.ts        one typed error class per business failure
│   ├── <entity>.repository.ts    persistence port (abstract class)
│   ├── <capability>.port.ts      what this module needs from another module or provider
│   └── <rule>.policy.ts          pure business predicates (canManage, pickSuccessor)
├── application/
│   ├── use-cases/<verb>-<entity>/
│   │   ├── <verb>-<entity>.use-case.ts
│   │   ├── <verb>-<entity>.input.ts
│   │   ├── <verb>-<entity>.output.ts      only when the result is more than the entity
│   │   └── <verb>-<entity>.use-case.spec.ts
│   └── services/                 orchestration shared by >=2 use cases, never an entry point
├── infrastructure/
│   ├── <orm>-<entity>.repository.ts
│   ├── in-memory-<entity>.repository.ts
│   └── <other-module>-<capability>.adapter.ts
└── presentation/http/
    ├── <entity>.controller.ts
    ├── <entity>.response.ts      domain -> response DTO mapper
    ├── <entity>-http-errors.ts   domain error -> HTTP status mapper
    ├── schemas/<entity>.schema.ts
    └── __tests__/<entity>.controller.spec.ts
shared/
├── infrastructure/               logger, db client, key-value store, email, background runner: port + adapters each
├── presentation/http/            schema validation pipe, secret guards, body limits
└── testing/                      HTTP test app builder, fakes shared by several modules
```

## Layers

| Layer | Owns | Never imports |
|---|---|---|
| `domain/` | Business types, invariants, typed errors, ports, pure policies | application, infrastructure, presentation, any framework, ORM, HTTP library |
| `application/` | Use cases: load through ports, apply domain rules, persist, return | infrastructure, presentation, HTTP types. The DI decorator is the only tolerated framework import |
| `infrastructure/` | Adapters implementing ports against real tech (DB, cache, email, other modules) | presentation |
| `presentation/` | Controllers, guards, pipes, request schemas, response and error mappers | — (outermost) |

Dependencies point inward: presentation → application → domain. Infrastructure depends on domain because it implements domain ports; domain and application never reference an infrastructure class. Presentation may depend on a concrete infrastructure class only when that code is transport glue, not business logic.

## Duplication

Two occurrences are not automatically an abstraction. Escalate in order:

1. Extract a function — covers almost every real duplication.
2. Composition — when the shared and varying parts change independently, or the "shared" part is two unrelated things that look alike today.
3. Inheritance / Template Method — only with one algorithm, exactly one point of variation, and a third variant that is a near-certain next step.

## Dependencies

A port (abstract class or interface) is earned by one of:

- A second real implementation exists or is concretely scheduled.
- A test double must replace the dependency and the real one is expensive or impossible to construct in tests (DB, network, clock-sensitive provider).
- The dependency crosses a module or bounded-context boundary.

Otherwise depend on the concrete class. A port with one implementation, no test double, and no boundary is ceremony, not DIP. Prefer abstract classes over interfaces when the DI container needs a runtime token.

## Folder organization

Layer folders start flat. Split into sub-concept folders only when all hold:

- ≥2 distinct sub-concepts, each already ≥2 related files (entity + port, entity + errors).
- The sub-concepts share few imports; a split that hides shared coupling is worse than flat.
- Finding a file by name prefix is failing or about to (usually at the 3rd–4th sub-concept).

Stay flat for one cohesive concept with a handful of files. Files every sub-concept imports (`<module>.types.ts`, `<module>.errors.ts`) stay at the layer root after a split. Splitting `infrastructure/` by implementation strategy (`orm/`, `in-memory/`, `fake/`) is valid when each strategy has several adapters. A folder that stays flat after review is the rule working, not an unfinished refactor. Never create a folder for a single file.

## Constants

- Local `const`: exactly one consumer.
- `<module>.constants.ts`: ≥2 consumers in the module, or two consumers forming a contract that must stay in sync (a header name a guard and a controller both read).
- Shared across independently deployed apps: flag the duplication and confirm which side owns the contract before unifying it.
- Request limits (max lengths, max items) live next to the schema that enforces them as a named object (`NOTE_LIMITS`), not as magic numbers.

## Cross-module communication

- Synchronous need: the consumer declares a port in its own `domain/` named for what it needs (`StockReservationPort`, not `InventoryServicePort`). An adapter in its `infrastructure/` calls the producer's exported use case. The producer exports use cases through `index.ts` and the module's exports; nobody imports another module's `domain/` internals or `infrastructure/` classes, except the adapter reading the producer's public types.
- Tests of the consumer bind the port to an in-memory or recording adapter, so the producer module is never booted.
- Asynchronous or multiple listeners: a domain event. Not for a single synchronous caller.
- Work that must not delay the response (recalculations, notifications): call a port whose adapter runs it on a background runner — see `data-integrity.md#background-work`.

## Circular dependencies

A cycle between modules usually means the boundary is wrong: first try moving the shared concept into the module that should own it. When two modules legitimately call each other's use cases through ports (A asks B to start a series; B creates A's records), keep the cycle out of the domain — each side depends only on its own port — and break the remaining DI wiring cycle with the framework's lazy reference (`nestjs.md#circular-module-wiring`).

## Module vs bounded context

A DI module is a wiring boundary; a bounded context is a language boundary. One module usually holds a whole context with many use cases. Never split a module per entity or per use case.

## Portability

- Business and infrastructure code must survive moving to another runtime or framework with minimal edits: no web-framework or hosting-platform APIs outside presentation and wiring.
- Optional infrastructure (cache, error tracking, analytics, captcha, queues) sits behind a port, is enabled by environment variables, and the app keeps working when it is absent or down.
- Validate configuration at boot with a schema; fail fast on invalid values. Optional integrations use all-or-none variable groups.
- Name env vars, health checks, and docs after the technology (`REDIS_URL`), never the vendor.
