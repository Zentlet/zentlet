# NestJS reliability packages (health checks, resilience, locks)

Branch: chore/migrate-turborepo. Test runner: `turbo test --filter=@zentlet/api` (vitest), `turbo typecheck` / `turbo lint --filter=@zentlet/api`.

## Specs

- S1: Health checks. User pasted the NestJS Terminus "Health checks" doc. Approved via AskUserQuestion: "Health checks (Terminus)". No existing `/health` endpoint.
- S2: Resilience. User pasted the `@nestjs/resilience` doc. Approved: "Resilience en MercadoPago/WhatsApp/email". Scope: `mercadopago.provider.ts`, `whatsapp-cloud.messenger.ts`, `resend-email-sender.ts` — all plain infrastructure providers (not controllers/entrypoints), so decorators don't apply; use the policy-object API (`ResilienceService.create()`/`preset()` + `.execute()`).
- S3: Distributed locks. User pasted the `@nestjs/locks` doc and, despite my pushback (no `@Cron()`/`@Interval()` exists in the repo), explicitly chose to include it. Scope: register the module + a Prisma-backed `LockStore` only — no consumer, since there is nothing to protect yet. Documented in `nestjs-ecosystem-catalog.md` as "infra registered, no consumer yet".
- Other pasted docs (Outbox, Durable Workflows, Events, Queues/BullMQ, Mail, File storage) are NOT implemented: user asked to "registralos en la skill ... que se puede implementar" — catalogued only, in `.claude/skills/backend-engineering/references/nestjs-ecosystem-catalog.md`, done.

## Tasks

- T1: S1 — install `@nestjs/terminus`, add `HealthModule`/`HealthController` with `/health/live` and `/health/ready` (Prisma check). Route: inline. DONE — verified: `tsc --noEmit` clean, `vitest run` 655/655 passed, `oxlint --type-aware` clean.
- T2: S2 — install `@nestjs/resilience`, register `ResilienceModule.forRoot()`, wrap the 3 clients' outbound calls with policy objects. Route: inline. DONE — same verification run. Fixed a regression this surfaced: `auth.module.spec.ts` builds `AuthModule` standalone (not through `AppModule`) and stubs what the real app's global modules provide; added a `ResilienceService` stub to its `InfrastructureStubModule` since `MercadoPagoProvider` now needs it.
- T3: S3 — install `@nestjs/locks`, register module + Prisma `LockStore`. Route: inline. PARTIAL — `DistributedLock` model added to `platform.prisma`, `PrismaLockStore` (apps/api/src/shared/infrastructure/locks/prisma-lock-store.ts) and `LocksModule` wrapper (same folder) written and registered in `app.module.ts`; `tsc`/tests/lint all pass. BLOCKED: no migration generated yet — `prisma migrate dev` needs `DATABASE_URL`, which isn't in the shell env, and reading `.env` is blocked by an environment deny-rule. Waiting on the user to run the migration or supply the value another way. Until the migration runs, the `distributed_lock` table doesn't exist — the store will error at runtime, but nothing calls it yet (no consumer, per S3), so this doesn't block anything else.

## Log

- L1 (verbatim intent): user pasted 9 NestJS doc pages one after another (Resilience, Outbox, Durable Workflows, Distributed locks, Health checks, Events, Queues, Mail, File storage), asking first "revises si se puede implementar esto patrones pero ademas quiero que lo añadas a la documentacion de netjs para cuando sean necesarios se usane", then for each subsequent paste "esto tambien agregalo a nestjs cuando sea necesario" / "Esto tambien por fa" / "todo esos modulos por fa", then finally clarified: "registralos en la skill todo lo que te estoy pasando ok??no le olvides de comentar o linky deja comentado que se puede implemntat".
- Investigation before implementing: verified all 9 packages are real on the npm registry (none fabricated). Found existing infra that two of the docs would duplicate: `shared/infrastructure/background/in-process-background-runner.ts` (fire-and-forget, no persistence — gap BullMQ would close) and `shared/infrastructure/email/resend-email-sender.ts` (no templating — gap @nestjs/mail would close). No existing `@Cron()`/`@Interval()`, no existing file upload code.
- User confirmed via AskUserQuestion: implement Health checks, Resilience (3 named clients), and Locks now; catalog the rest.
