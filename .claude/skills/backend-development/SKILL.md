---
name: backend-development
description: "Trigger: backend feature, API endpoint, use case, repository, module, backend tests, hexagonal architecture, DDD. Build, test and ship backend features."
license: Apache-2.0
metadata:
  author: "cesarcunyarache"
  version: "1.0"
---

## Activation Contract

Load before designing, writing, testing, refactoring, or reviewing server-side code (endpoints, use cases, repositories, modules, guards, jobs, schema changes, tests). "Apply this skill to X" means change X until every Hard Rule holds, then verify; findings alone suffice only for review-only requests.

## Hard Rules

1. Judgment over reflex: add a pattern, port, folder, or package only when you can name the concrete failure it prevents here. Pick the simplest design that keeps invariants, boundaries, security, and maintainability.
2. Dependencies point inward: presentation → application → domain; infrastructure implements domain ports. Domain imports no framework, ORM, or HTTP type.
3. One use case per business operation with one `execute(input)`; controllers only validate, call one use case, and map the result.
4. A port needs a second implementation, a test double, or a module boundary; otherwise depend on the concrete class.
5. Names carry meaning; zero comments. Honest types (`T | null`); expected failures return named result unions, never booleans or raw ORM errors.
6. The write itself enforces authorization and invariants (owner-scoped conditional write, constraint, transaction). Retriable creates are idempotent.
7. Map errors once per layer; clients get stable status codes and messages, never stack traces.
8. Test-first: one RED per rule, one test per touched existing behavior, assert through public interfaces; in-memory doubles replicate every guard of the real adapter.
9. Generate schema migrations with the ORM tool; never hand-write them.
10. Optional infrastructure is env-gated behind a port; the app works when it is absent.
11. Never report done without typecheck, lint, and the relevant suites observed passing.

## Decision Gates

| Situation | Reference |
|---|---|
| New feature or endpoint, porting existing behavior | `references/feature-workflow.md` |
| Layer, folder, port, constant, cross-module call, cycle | `references/architecture.md` |
| Rule placement: policy, use case, application service | `references/domain-driven-design.md` |
| Naming, flow, types, imports | `references/code-style.md` |
| Behavior varies by type or wraps a call | `references/design-patterns.md` |
| Concurrent, retried, background, or schema write | `references/data-integrity.md` |
| Auth, secrets, webhooks, providers, abuse | `references/security.md` |
| Error types and status codes | `references/error-handling.md` |
| Route, DTO, status, pagination, error message change | `references/api-contract-design.md` |
| Test level, doubles, fixtures, suites | `references/testing.md` |
| Query on growing table or list endpoint | `references/performance.md` |
| Logs, metrics, health checks | `references/observability.md` |
| Weakly tested code, large replacement | `references/refactoring-safety.md` |
| Adding a framework package | `references/ecosystem-catalog.md` |
| NestJS/Prisma wiring, guards, pipes, `forwardRef`, transactions | `references/nestjs.md` |

## Execution Steps

1. Read the request, the target module, and its nearest sibling feature; reuse their conventions and shared helpers.
2. Classify risk and size (`feature-workflow.md`).
3. Write failing tests: use-case specs with in-memory adapters, controller specs over HTTP; observe RED.
4. Build inside-out: domain → port → use case → ORM + in-memory adapters → schema, controller, mappers → wiring. Start from `assets/nestjs-prisma/src/`.
5. Reach GREEN, refactor while green, self-review the diff against the Hard Rules.
6. Run typecheck, lint, focused specs, full suite, plus integration/e2e when persistence or wiring changed.
7. Commit per work unit with Conventional Commits; high-risk units get an independent review.

## Output Contract

Return: files changed by layer; Hard Rules and gates applied with a one-line reason each; rule → test mapping; verification commands with observed results; `Risk: item N (reason)` or `Risk: none`.

## References

- `references/*.md` — one file per gate above; core files are framework-neutral, `nestjs.md` holds NestJS + Prisma specifics.
- `assets/nestjs-prisma/src/` — reference module (`modules/note`: use cases, specs, ports, ORM and in-memory adapters, controller) and shared pieces (validation pipe, secret guard, background runner, DB error helpers, HTTP test app).
