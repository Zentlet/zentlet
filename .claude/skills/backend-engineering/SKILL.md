---
name: backend-engineering
description: "Trigger: backend code, NestJS, guard, service, use case, module, clean architecture, DDD, SOLID, security, concurrency. Judgment-first backend TypeScript engineering, not mechanical rules."
license: Apache-2.0
metadata:
  author: "cesarcunyarache"
  version: "2.0"
---

# Backend Engineering

## Activation Contract

Load before writing, editing, or reviewing backend TypeScript in this repo
(guards, services, use cases, controllers, modules, `apps/api/**`) or on
requests for "buenas prácticas", "clean code", "SOLID", "clean
architecture", "DDD".

## Hard Rules

Clean Code, SOLID, DRY, YAGNI, KISS guide every rule below — but a
principle's name is never the justification by itself; name the concrete
problem it solves here before applying it. **Choose the simplest design
that preserves business invariants, architectural boundaries, security,
and maintainability.**

0. **(Judgment over reflex)** Don't apply a pattern because its name
   matches. If you can't name the concrete failure it prevents here, skip it.
1. **(Naming)** Every name reads as what it is, no comment needed. A name
   that needs explaining gets renamed, not commented.
2. **(No comments)** Default to zero comments — readability comes from the
   code itself, never from text next to it. Don't explain what a block
   does; rename or extract until it's obvious instead. The only exception
   is a genuine "why" that no name or extraction could ever express (rare)
   — never a comment that restates what the code already says.
3. **(SRP/OCP/LSP/ISP)** Don't extract an abstraction from 2 occurrences by
   reflex — `architecture.md#duplication`.
4. **(Honest types)** Return `T | null` for "0 or 1 item", never `T[]`
   with a loop.
5. **(DIP)** An interface/port needs a real 2nd implementation, a test
   double, or a module boundary — `architecture.md#dependencies`.
   Otherwise depend on the concrete class.
6. **(YAGNI)** No entity per table, no module per entity, no
   event/factory/adapter without a current need — `domain-driven-design.md`.
7. **(Consistency)** Every `if` uses braces, even one-line. Imports:
   external packages first (alphabetical, inline `type` modifier for mixed
   imports), one blank line, then relative imports ordered by depth —
   furthest `../` first, `./` last; `import type` when the whole import is
   types-only.
8. Security, concurrency, errors, testing, observability are not optional —
   check their reference before touching auth, money, external calls, or
   shared mutable state.

## Decision Gates

| Situation | Decide between | Reference |
|---|---|---|
| Duplicated logic | Function → composition → inheritance, in that order | `architecture.md#duplication` |
| New dependency | Contract (interface) or direct controlled dependency | `architecture.md#dependencies` |
| A business rule | Domain or Application | `domain-driven-design.md` |
| A constant/metadata key | Local, module-shared, or cross-app-shared | `architecture.md#constants` |
| Reusable logic | Pure function, injectable service, or abstraction | `nestjs.md#providers` |
| Cross-module communication | Public contract call or domain event | `architecture.md#communication` |
| Concurrent write | Transaction, explicit lock, or store's atomic primitive | `data-integrity.md` |
| HTTP-layer logic | Guard, interceptor, pipe, or controller | `nestjs.md#request-lifecycle` |
| Persisted entity | Domain model or infra row model | `domain-driven-design.md#entities-vs-persistence` |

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
- `references/domain-driven-design.md` — Entity/VO/Aggregate/Domain Service/Use Case/Repository/Bounded Context/Event: when each earns its keep.
- `references/nestjs.md` — Module/Guard/Interceptor/Pipe/Filter/Middleware: responsibility and layer of each.
- `references/security.md` — validation, authN/authZ, rate limiting, abuse/enumeration, sensitive data, external providers.
- `references/data-integrity.md` — transactions, locking, race conditions, idempotency, retries, Outbox.
- `references/error-handling.md` — error layering and HTTP status mapping.
- `references/testing.md` — unit/integration/e2e scope, testing through behavior, concurrency/external testing.
- `references/observability.md` — structured logging, correlation IDs, metrics, tracing: when each pays off.
- `references/example-refactor.md` — worked example from this repo, with its limits as precedent.
