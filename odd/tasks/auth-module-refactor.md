Objective: apply backend-engineering skill findings across apps/api/src/modules/auth (domain, application, infrastructure, presentation). Branch: chore/migrate-turborepo. Delivery: work-unit commits on this branch, no PR yet. Test runner: `cd apps/api && npx vitest run src/modules/auth`, typecheck `npx tsc --noEmit`.

## Specs

S1. Two parallel read-only audits (domain+application, infra+presentation) against the skill's Hard Rules found 14 candidate issues. Two were verified WRONG and rejected (not specs to implement, kept here as record):
  - Rejected: reorder guards to `RateLimitGuard, EmailRateLimitGuard, CaptchaGuard` — verified `base-rate-limit.guard.ts`'s `hit()` increments on every guard execution, not only on success; this order would let a failed-captcha request spend the victim's email rate-limit budget, reintroducing exactly what `abuse-protection.spec.ts` ("are not spent by requests that fail the captcha") already guards against. Current order is correct.
  - Rejected: replace `NewUserOnboardingService`'s direct call to `EnsurePrivateTransactionListUseCase` with a domain event — verified `EnsurePrivateTransactionListUseCase` is already in `TransactionModule`'s `exports`, i.e. already the sanctioned "public contract call, same process" pattern per `architecture.md#communication`; that doc explicitly calls introducing an event bus for a single synchronous caller YAGNI.

S2. User decision: delete the dead parallel session/Apple-native-sign-in subsystem entirely — `GetSessionUseCase`, `SignOutUseCase`, `SignInWithAppleUseCase` (+ their input/output/spec files), the `SessionRepository` port and its two implementations (`PrismaSessionRepository`, `InMemorySessionRepository`), and `JoseAppleIdentityVerifier`'s eager wiring (confirmed: no HTTP endpoint reaches any of these — only self-references and specs). If native Apple sign-in is needed later, rebuild it reusing `ResolveOAuthAccountUseCase`'s flow (which already handles the identical find-or-create-and-link race correctly).

S3. User decision: do NOT add `@@unique([email])` on `User` or `@@unique([providerId, accountId])` on `Account`, and do NOT run a Prisma migration, for now. Leave `resolve-oauth-account.use-case.ts`'s existing catch/retry race handling as-is (it is currently inert without the DB constraint — known, documented gap, not to be removed).

S4. `EmailAlreadyRegisteredError` (auth.errors.ts) must not embed the raw email in `Error.message` — latent PII-in-logs risk if anything ever logs `error.message` on an uncaught exception (its only current consumer already discards the message).

S5. `EmailNotVerifiedError.user` (auth.errors.ts) must be narrowed from the full `User` entity to `{ id: string; email: string }` — verified `@nestjs/authentication`'s `EmailVerificationService.send()` only requires `{ id, email }`, so nothing downstream needs more.

S6. `auth.controller.ts`'s `InvalidCredentialsError` → `UnauthorizedException` mapping must include `code: 'INVALID_CREDENTIALS'`, matching every other mapped error in this module's `{code, message}` convention.

S7. `oidc.controller.ts`'s callback catch must not let a non-`HttpException` error (infra/network failure) reach the client as a raw 500 — it must still redirect to the generic login-error page, per `error-handling.md`'s "never let a raw infrastructure error reach Presentation unmapped".

S8. The captcha fail-open-on-missing-config path (`captcha.guard.ts` + `turnstile-captcha-verifier.ts`) must fail fast at boot in production instead of only a runtime `logger.warn`, so a misconfigured deploy can't silently run with bot/abuse protection off module-wide for sign-up/resend-verification/forgot-password.

S9. The `'credential'` provider-id magic string duplicated in `infrastructure/account/in-memory-account.repository.ts` must reuse the same constant `prisma-account.repository.ts` already defines, instead of a second hardcoded literal that could silently diverge.

Not in scope (noted, not actioned): pervasive braceless one-line `if`s across the module — audit itself called this uniform house style worth a lint rule (`curly: all`), not a per-site fix; no behavior risk, left alone.

## Tasks

- [x] T1 (S2): delete dead session/Apple-native subsystem. Route: inline. Risk: none (verified unreachable from any HTTP endpoint; deleting unreachable code). Commit: pending (next commit).
- [x] T2 (S4): strip raw email from `EmailAlreadyRegisteredError.message`. Route: inline. Risk: none. Commit: pending (next commit).
- [x] T3 (S5): narrow `EmailNotVerifiedError.user` to `{id, email}`. Route: inline. Risk: none. Commit: pending (next commit).
- [x] T4 (S6): add `code: 'INVALID_CREDENTIALS'` to the sign-in controller mapping. Route: inline. Risk: none. Commit: pending (next commit).
- [x] T5 (S7): OIDC callback catches any error, redirects with generic code. Route: inline. Risk: item 2 (security/auth flow — a wrong catch-all could mask a real failure as success; mitigated by logging the unexpected case and keeping the redirect's error code generic, not claiming success). Commit: pending (next commit).
- [x] T6 (S8): fail fast at boot in production when `TURNSTILE_SECRET_KEY` is missing. Route: inline. Risk: item 2 (security — a wrong implementation could either still fail open, or crash boot in environments that legitimately don't need captcha; mitigated by scoping the throw to `NODE_ENV === 'production'` only, mirroring the existing warn's own scoping). Commit: pending (next commit).
- [x] T7 (S9): extract shared `CREDENTIAL_PROVIDER_ID` constant, reuse in the in-memory repo. Route: inline. Risk: none. Commit: pending (next commit).

All tasks done. Verification: `npx tsc --noEmit` clean; `npx vitest run src/modules/auth` 129/129; full `npx vitest run` (whole apps/api) 576/576.

## Log

L1 (verbatim): "revisa todas dentro de auth y implementa el refactor con la skill backen enginier por fa"
L2: Two parallel read-only audits ran (domain+application; infra+presentation) against backend-engineering skill Hard Rules, 7 findings each. Cross-checked both against the actual guard/module code before accepting anything (Hard Rule 0 — judgment over reflex, trust but verify delegated findings): rejected 2 of 14 as factually wrong (see S1). User chose to delete the dead Apple/session subsystem (S2) and to skip the Prisma unique-constraint migration for now (S3).

L3: All 7 tasks implemented and committed in 3 work units on chore/migrate-turborepo (local, not pushed): 3ed7d3a (T1, dead subsystem removal), d719af2 (T2-T7), d523bb2 (addendum — apps/api/src/config/apple orphaned by T1's deletion, removed too; outside the auth folder but a direct consequence of T1, flagged to the user). Final verification: tsc clean, full `apps/api` vitest suite 573/573 passing.
