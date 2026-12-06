---
name: backend-engineering
description: "Trigger: backend code, NestJS, guard, service, use case, module, clean architecture, DDD, SOLID, security, concurrency. Judgment-first backend TypeScript engineering, not mechanical rules."
license: Apache-2.0
metadata:
  author: "cesarcunyarache"
  version: "2.4"
---

# Backend Engineering

## Activation Contract

Load before writing, editing, or reviewing backend TypeScript in this repo
(guards, services, use cases, controllers, modules, `apps/api/**`) or on
requests for "buenas prácticas", "clean code", "SOLID", "clean
architecture", "DDD".

**This skill governs implementation, not just audit.** "Apply this skill to
module X" means refactor X until every Hard Rule holds — rename, extract,
move files, delete comments, add braces — then verify. A report that only
lists findings without changing the code has not applied the skill. Reading
first (Execution Steps #1-3) is preparation for that change, never the
deliverable by itself — unless the request is explicitly "review only".

## Hard Rules

Clean Code, SOLID, DRY, YAGNI, KISS guide every rule below — but a
principle's name is never the justification by itself; name the concrete
problem it solves here before applying it. **Choose the simplest design
that preserves business invariants, architectural boundaries, security,
and maintainability.**

0. **(Judgment over reflex)** Don't apply a pattern because its name
   matches. If you can't name the concrete failure it prevents here, skip it.
1. **(Naming)** Every name — variable, function, class, field — reads as
   what it is, no comment needed. A name that needs explaining gets
   renamed, not commented. A name earns its length from what it must
   disambiguate; `amount` next to three other kinds of amount is a bug
   waiting to happen (e.g. `amountCentsResolvedByCaller` vs a provider's
   own `amount` on a different type), while `i` in a 2-line loop is fine.
   Never name a variable, log field, or error message after data it must
   not leak (password, token, full card/account number, raw secret) —
   naming is part of the security surface, not just readability.
2. **(No comments)** Zero comments, no exceptions — readability comes from
   the code itself, never from text next to it. Don't explain what a block
   does or why it does it; rename, extract, or restructure until it's
   obvious instead. If a decision is genuinely non-obvious, make the name
   say it (e.g. `nextDueDateReadBeforeThisRun`, `maxOneOptimisticRetry`)
   rather than writing a comment next to a plain one.
3. **(SRP/OCP/LSP/ISP)** Don't extract an abstraction from 2 occurrences by
   reflex — `architecture.md#duplication`.
4. **(Honest types)** Return `T | null` for "0 or 1 item", never `T[]`
   with a loop.
5. **(DIP)** An interface/port needs a real 2nd implementation, a test
   double, or a module boundary — `architecture.md#dependencies`.
   Otherwise depend on the concrete class.
6. **(YAGNI)** No entity per table, no module per entity, no
   event/factory/adapter without a current need — `domain-driven-design.md`.
   Same discipline applies to folders: don't create one for a single file,
   and don't leave ≥2 clearly distinct sub-concepts flattened together
   either — `architecture.md#folder-organization`.
7. **(Consistency)** Every `if` uses braces, even one-line. Imports:
   external packages first (alphabetical, inline `type` modifier for mixed
   imports), one blank line, then relative imports ordered by depth —
   furthest `../` first, `./` last; `import type` when the whole import is
   types-only.
8. Security, concurrency, errors, testing, observability are not optional —
   check their reference before touching auth, money, external calls, or
   shared mutable state.
9. **(No speculative infra)** A first-party NestJS package is worth
   installing only for a concrete, named gap in this repo, never because
   its tutorial sounds relevant — `nestjs-ecosystem-catalog.md`.

## Decision Gates

| Situation | Decide between | Reference |
|---|---|---|
| Duplicated logic | Function → composition → inheritance, in that order | `architecture.md#duplication` |
| New dependency | Contract (interface) or direct controlled dependency | `architecture.md#dependencies` |
| A capability NestJS ships a package for (queues, mail, storage, resilience, outbox, workflows, locks, events) | Check the real gap and current status first | `nestjs-ecosystem-catalog.md` |
| A business rule | Domain or Application | `domain-driven-design.md` |
| A constant/metadata key | Local, module-shared, or cross-app-shared | `architecture.md#constants` |
| Reusable logic | Pure function, injectable service, or abstraction | `nestjs.md#providers` |
| Cross-module communication | Public contract call or domain event | `architecture.md#communication` |
| Concurrent write | Transaction, explicit lock, or store's atomic primitive | `data-integrity.md` |
| HTTP-layer logic | Guard, interceptor, pipe, or controller | `nestjs.md#request-lifecycle` |
| Persisted entity | Domain model or infra row model | `domain-driven-design.md#entities-vs-persistence` |
| A layer folder (`domain/`, `infrastructure/`) growing flat files | Keep flat or split into sub-concept folders | `architecture.md#folder-organization` |
| Shared logic reused by ≥2 use cases | Domain Service, Application Service, or stays duplicated-but-simple | `domain-driven-design.md#service-placement` |
| Several `.spec.ts` siblings in one folder | Colocated next to source, or grouped under `__tests__/` | `testing.md#test-file-organization` |
| Behavior must vary by type/condition, or be added around an existing call without editing it | Name the GoF/architectural pattern that fits (Strategy, Decorator, Factory, Observer, Chain of Responsibility, ...) and check it's actually earned here, not already covered by an existing mechanism | `design-patterns.md` |
| A query over a growing table, or a list returned to a client | Check N+1, projection, pagination, indexing before shipping | `performance.md` |
| Touching a module with weak/no test coverage for the behavior you're about to change | Characterization tests first; strangler pattern if the module is too large to replace at once | `refactoring-safety.md` |
| A change to route shape, DTO fields, status codes, pagination format, or error codes | Additive (safe) vs breaking (needs versioning/deprecation window) | `api-contract-design.md` |

## Execution Steps

1. Inspect existing code and its execution flow before writing anything.
2. Identify responsibilities/dependencies already covering this case —
   reuse before introducing a new one.
3. Flag security/concurrency/data-integrity risks before choosing a
   solution.
4. Pick the simplest solution that meets the real requirement, not the
   most general one.
5. Implement a scoped change; review your own diff before calling it done.
6. Run `tsc --noEmit` and the relevant test suite; don't report done
   otherwise.
7. Reviewing: report findings by severity first. Implementing: skip
   open-ended analysis once a justified solution is clear — act.

## Output Contract

State: which Hard Rules and Decision Gate paths applied (name them),
which references you consulted, and verification commands run with results.

## References

- `references/architecture.md` — layers, dependency rule, module boundaries, extraction/constant/dependency thresholds.
- `references/design-patterns.md` — catalog of classic design patterns (Strategy, Factory, Builder, Decorator, Adapter, Facade, Observer, Command, Chain of Responsibility, Specification, Singleton), each with the concrete problem it solves, the SOLID principle it serves, its reflex misuse, and where it already exists in this repo under a different name.
- `references/domain-driven-design.md` — Entity/VO/Aggregate/Domain Service/Use Case/Repository/Bounded Context/Event: when each earns its keep.
- `references/nestjs.md` — Module/Guard/Interceptor/Pipe/Filter/Middleware: responsibility and layer of each.
- `references/security.md` — validation, authN/authZ, rate limiting, abuse/enumeration, sensitive data, external providers.
- `references/data-integrity.md` — transactions, locking, race conditions, idempotency, retries, Outbox.
- `references/error-handling.md` — error layering and HTTP status mapping.
- `references/testing.md` — unit/integration/e2e scope, testing through behavior, concurrency/external testing.
- `references/observability.md` — structured logging, correlation IDs, metrics, tracing: when each pays off.
- `references/example-refactor.md` — worked example from this repo, with its limits as precedent.
- `references/nestjs-ecosystem-catalog.md` — first-party NestJS packages (resilience, outbox, workflows, locks, events, queues, mail, storage, terminus), each against the real gap it would close in this repo.
- `references/performance.md` — N+1, projection, pagination, indexing, caching, connection pooling: when each pays off, with examples from this repo.
- `references/refactoring-safety.md` — characterization tests before touching untested code, strangler pattern for large modules, verifying against the whole suite, gating risky refactors behind a feature flag.
- `references/api-contract-design.md` — DTO vs domain model, pagination convention, versioning, backward compatibility, idempotency and error contracts at the API boundary.
