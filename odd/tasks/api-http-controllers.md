# apps/api HTTP layer: switch apps/web to apps/api by URL only

Branch: chore/migrate-turborepo (no new branches). Delivery: ask-on-risk, work-unit commits by explicit path. Test runner: `cd apps/api && npx vitest run <path>`, `npx tsc --noEmit`, `npx oxlint --type-aware <path>`.
Context: readiness audit (2026-12-07) found every apps/api module except auth has use cases but zero controllers; apps/web still serves its own `/api/**` route handlers.

## Specs

- S1: "quiero verificar si esta listo para cambiar de mi nextjs a mi api con solo la url" — apps/api must serve the same routes apps/web serves today, so that setting `NEXT_PUBLIC_API_URL` is the only change in apps/web. Every controller mirrors the apps/web route exactly: path (including the `api/` prefix, e.g. `@Controller('api/budget')`), HTTP method, request body/query schema, success status code (200 vs 201 vs 204), response JSON shape, and error responses `{ message }` with the same message and status as apps/web's `*.http-errors.ts` tables and route-helpers (`401 Unauthorized`, `422 "<path>: <issue>"` / `Invalid body` / `Invalid query`). Any unavoidable difference is reported explicitly, never silent.
- S2: "auth dejalo para el final ok?" — auth (better-auth in apps/web vs `@nestjs/authentication` `sid` cookie in apps/api) is the last task.
- S3: "lanza agentes para que implementes cada uno par aun agente cada modulo ok?" — one delegated writer per module.
- S4: "usa mi skill backend enginier ok para todoo" — every writer loads `.claude/skills/backend-engineering/SKILL.md` and follows its Hard Rules.
- S5: "inicia con todos estos intera una y otra vez por fa hasta que termines ok?" — iterate (review, fix, re-run) until every module in scope serves its apps/web routes; then the remaining modules; then auth.
- S6 (from the audit): use cases that apps/web has and apps/api lacks are implemented in apps/api's application layer, mirroring apps/web's logic; no Prisma schema change and no migration (`prisma migrate dev` is run only by the user).

## Tasks

| ID | Spec | Scope | Route | Status | Commit |
|----|------|-------|-------|--------|--------|
| T0 | S1 | shared HTTP foundation: `rawBody` in main.ts, `UnprocessableEntitySchemaPipe`, `hasBearerSecret` + `CronSecretGuard`, `buildHttpTestApp` harness + spec | inline (shared files, parent-owned) | done — 5/5 tests, tsc clean | — |
| T1 | S1,S3,S4,S6 | budget: `api/budget`, `api/budget/[id]`, `api/budget/[id]/alerts`, `api/budget/[id]/limits/[effectiveFrom]` | delegated writer (parallel unit) | pending | — |
| T2 | S1,S3,S4,S6 | billing: `api/billing/{me,checkout,cancel,sync,webhooks/[provider],admin/refunds}`, `api/cron/billing-sync`. Risk: item 1 (money), item 2 (webhook signature, admin secret) | delegated writer (parallel unit) | pending | — |
| T3 | S1,S3,S4,S6 | transaction: `api/transaction`, `api/transaction/[id]`, `api/transaction/summary`, `api/list/**`, `api/list-invite/[token]`. Risk: item 2 (list authorization) | delegated writer (parallel unit) | pending | — |
| T4 | S1,S3,S4,S6 | category: `api/category`, `api/category/[id]` | delegated writer (parallel unit) | pending | — |
| T5 | S1,S3,S4,S6 | notification: `api/notification`, `api/notification/read`, `api/cron/notifications` | delegated writer (parallel unit) | pending | — |
| T6 | S1,S3,S4,S6 | whatsapp: `api/whatsapp/connection`, `api/whatsapp/webhook`. Risk: item 2 (webhook signature, phone→user trust boundary) | delegated writer (parallel unit) | pending | — |
| T7 | S1,S3,S4,S6 | inbox: `api/inbox/**`, `api/cron/gmail-watch`. Risk: item 2 (OAuth callback, Gmail push, inbound email webhook) | delegated writer (parallel unit) | pending | — |
| T8 | S1,S5 | remaining routes: `api/recurring-transaction/[id]`, `api/cron/recurring`, `api/feedback`, `api/account/{preferences,features,onboarding,export}`, `api/cookie-consent/**`, `api/cron/cleanup`, `api/health` | TBD after T1-T7 | pending | — |
| T9 | S5 | seam check (full suite) + one independent verifier over the high-risk units | parent + verifier | pending | — |
| T10 | S2 | auth bridge (last) | TBD | pending | — |

## Log

- L1 (2026-12-07): User — "auth dejalo para el final ok? inicia con todos estos intera una y otra vez por fa hasta que termines ok? lanza agentes para que implementes cada uno par aun agente cada modulo ok? usa mi skill backend enginier ok para todoo"
- L2 (2026-12-07): Audit evidence: only `modules/auth` has `*.controller.ts`; apps/web error contract is `{ message }` (route-helpers.ts), 422 for validation with `"<path>: <issue>"`; apps/web client reads `NEXT_PUBLIC_API_URL` in `core/services/api.service.ts`; CSRF protection lets requests without `Origin`/`Sec-Fetch-Site` through (webhooks, crons); global ThrottlerGuard (100/min per IP) replaces apps/web's per-user `writeLimit`. Known accepted differences: invalid JSON answers 400 (Express body parser) instead of 422; unhandled errors answer Nest's 500 body instead of the route-specific message.
- L3 (2026-12-07): T0 done inline: shared pieces created before launching writers so the 7 units reuse one validation pipe, one cron guard and one test harness.
