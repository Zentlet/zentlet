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
| T0 | S1 | shared HTTP foundation: `rawBody` in main.ts, `UnprocessableEntitySchemaPipe`, `hasBearerSecret` + `CronSecretGuard`, `buildHttpTestApp` harness + spec | inline (shared files, parent-owned) | done — 5/5 tests, tsc clean | 7203d5a |
| T1 | S1,S3,S4,S6 | budget: `api/budget`, `api/budget/[id]`, `api/budget/[id]/alerts`, `api/budget/[id]/limits/[effectiveFrom]` | delegated writer (parallel unit) | done — 82 tests; new list/delete use cases; list check widened to apps/web's `listPlacement.accepts` rule (owner/editor, not archived, private or same-currency shared). Risk: item 2 — pending independent verification (T9) | (this commit) |
| T1b | S1,S6 | budget alert checks: apps/web schedules `budgetMonitor.scheduleCheck` after limit/alert changes (and transaction writes) and delivers notifications; apps/api's `BudgetNotifier` only logs, no dedupe | TBD | pending — parity gap (alerts never reach the user) | — |
| T2 | S1,S3,S4,S6 | billing: `api/billing/{me,checkout,cancel,sync,webhooks/[provider],admin/refunds}`, `api/cron/billing-sync`. Risk: item 1 (money), item 2 (webhook signature, admin secret) | delegated writer (parallel unit) | done — 131 tests; new summary + reconcile use cases, plan catalog ported; fixed the pre-existing mercadopago.provider.spec failure; pending independent verification (T9) | (this commit) |
| T3 | S1,S3,S4,S6 | transaction: `api/transaction`, `api/transaction/[id]`, `api/transaction/summary`, `api/list/**`, `api/list-invite/[token]`. Risk: item 2 (list authorization) | delegated writer (parallel unit) | pending | — |
| T4 | S1,S3,S4,S6 | category: `api/category`, `api/category/[id]` | delegated writer (parallel unit) | done — 39 tests; new update/delete use cases; idempotent create with client id; Risk: item 3 (`ListCategoriesUseCase` now newest-first, consumed by whatsapp matcher) | 59d9a39 |
| T5 | S1,S3,S4,S6 | notification: `api/notification`, `api/notification/read`, `api/cron/notifications` | delegated writer (parallel unit) | done — 27 tests; cron body adds `sent/retried/failed` (additive) | 8a3d345 |
| T6 | S1,S3,S4,S6 | whatsapp: `api/whatsapp/connection`, `api/whatsapp/webhook`. Risk: item 2 (webhook signature, phone→user trust boundary) | delegated writer (parallel unit) | done — 70 tests; HMAC over raw bytes, fail-closed config; pending independent verification (T9) | 3c30511 |
| T6b | S1,S6 | whatsapp non-text messages: apps/web transcribes audio, reads receipt images and handles button choices; apps/api only handles text (counted, logged, no reply) | TBD | pending — parity gap that blocks the whatsapp switch | — |
| T7 | S1,S3,S4,S6 | inbox: `api/inbox/**`, `api/cron/gmail-watch`. Risk: item 2 (OAuth callback, Gmail push, inbound email webhook) | delegated writer (parallel unit) | done — 126 tests; accept now records the real transaction through an `InboxLedger` port bound to `CreateTransactionUseCase` (idempotent by inbox item id); pending independent verification (T9) | (this commit) |
| T7b | S1 | webhook body limits: apps/web accepts 4 MB on inbound email and 1 MB on the WhatsApp webhook; Express default is 100 KB | inline (parent, main.ts) | done — `registerJsonBodyParsers`: path-filtered `useBodyParser('json')` for the two webhooks, then the 100 KB default (Nest skips its own once a `jsonParser` exists); raw bytes kept; 4 tests; no new dependency | (this commit) |
| T8 | S1,S5 | remaining routes: `api/recurring-transaction/[id]`, `api/cron/recurring`, `api/feedback`, `api/account/{preferences,features,onboarding,export}`, `api/cookie-consent/**`, `api/cron/cleanup`, `api/health` | TBD after T1-T7 | pending | — |
| T9 | S5 | seam check (full suite) + one independent verifier over the high-risk units | parent + verifier | pending | — |
| T10 | S2 | auth bridge (last) | TBD | pending | — |

## Log

- L1 (2026-12-07): User — "auth dejalo para el final ok? inicia con todos estos intera una y otra vez por fa hasta que termines ok? lanza agentes para que implementes cada uno par aun agente cada modulo ok? usa mi skill backend enginier ok para todoo"
- L2 (2026-12-07): Audit evidence: only `modules/auth` has `*.controller.ts`; apps/web error contract is `{ message }` (route-helpers.ts), 422 for validation with `"<path>: <issue>"`; apps/web client reads `NEXT_PUBLIC_API_URL` in `core/services/api.service.ts`; CSRF protection lets requests without `Origin`/`Sec-Fetch-Site` through (webhooks, crons); global ThrottlerGuard (100/min per IP) replaces apps/web's per-user `writeLimit`. Known accepted differences: invalid JSON answers 400 (Express body parser) instead of 422; unhandled errors answer Nest's 500 body instead of the route-specific message.
- L3 (2026-12-07): T0 done inline: shared pieces created before launching writers so the 7 units reuse one validation pipe, one cron guard and one test harness.
- L4 (2026-12-07): T5, T4, T6 landed and were spot-checked by the parent (diff inside surface, module tests re-run). T4 changed the shared `Category` type; T6's writer fixed the whatsapp fixture inside its own surface. WhatsApp accepted differences: Express 100 KB body limit (apps/web takes up to 1 MB), invalid JSON 400 before signature check, repeated `hub.verify_token` query params 403.
- L5 (2026-12-07): T1 landed and spot-checked (82 tests, no stale references to the removed `TransactionListOwnershipPort`). The 401 body from the global session guard is `{ message, statusCode, errorCode }` — additive over apps/web's `{ message }`.
- L6 (2026-12-07): T2 landed and spot-checked. Accepted differences: checkout email from `@CurrentUser()` (UserModule imports BillingModule, so billing cannot import it); return URL uses `APP_URL`; analytics `trackServerEvent` not ported. Open decision: the global 100/min-per-IP throttler also applies to webhooks and crons (Mercado Pago/Meta retry on 429).
- L7 (2026-12-07): T7 landed and spot-checked. Accepted differences: accept is not one DB transaction across modules (retry reuses the transaction by id; a concurrent dismiss can leave an unlinked transaction); OAuth redirects use 307 like Next.js; budget check after accepting an expense belongs to T1b.
