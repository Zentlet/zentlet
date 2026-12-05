# Replace better-auth with @nestjs/authentication (apps/api)

Branch: chore/migrate-turborepo (no new branches). Delivery: ask-on-risk, user checks each part before the next. Test runner: `pnpm --filter @zentlet/api test` (vitest), `pnpm --filter @zentlet/api typecheck`.
Reference doc (local copy): https://docs.nestjs.com/security/authentication.md

## Specs

- S1: "quiero que implementes eso por fa pero vamos pro partes para ir dando el check en esto susteituye better auth" — implement NestJS authentication (`@nestjs/authentication`) in parts, user checks each part; it replaces better-auth.
- S2: "que viva en apps/api y la web lo consuma" — login lives in apps/api; apps/web consumes it over HTTP (cookie session). Better-auth is removed from apps/web at the end.
- S3 (assumption): existing better-auth passwords (`salt:hex` scrypt, see `NodePasswordHasher`) must keep working; verify legacy hashes and rehash on sign-in.
- S4 (corrected, user asked to reuse `session`): the package keys sessions by SHA-256 of the token, stored in `session.token`; `updatedAt` holds last activity. No schema change; old better-auth rows (raw tokens) never match and expire out; current sessions are invalidated once at cutover.
- S5 (assumption): keep existing clean architecture (domain/application/infrastructure) and existing `SignInWithPassword`/`SignUp` use cases and `UserRepository` where possible; Prisma only in infrastructure.
- S6 (assumption): migrations only via `prisma migrate dev --name`, never hand-written.

## Tasks

- P1: Base + password sign-in + `GET /me` + sign-out, cookie session in Prisma store. (S1, S2, S3, S4, S5, S6) — inline, code done and verified (449 tests, tsc clean, HTTP spec); no migration needed: the store reuses the existing `session` table
- P2: Sign-up with legal consent header (`x-legal-consent` must equal LEGAL_VERSION). — inline, done and verified (460 tests, tsc, lint clean). Consent recording (UserConsent rows) deferred to P5 with the legal module port.
- P3: Email verification + password reset (existing `EmailService`/Resend instead of `@nestjs/mail`; es templates ported from apps/web). — inline, done and reviewed (485 tests, tsc, lint clean); independent security review (Risk item 2) done, fixes applied
- P4: Google and GitHub via OIDC with account linking. — inline, done and verified (526 tests, tsc, lint clean); independent security review pending
- P5: Rate limit (replace web `rateLimit`), Turnstile captcha, delete account (cancel subscription, hand over lists), signup hooks (private list, analytics). — pending
- P6: apps/web consumes the API (replace `auth-client` and `/api/auth/[...all]`), remove `better-auth`; iOS bearer tokens if needed. — pending

## Log

- L1 (2026-12-05): "Read from https://docs.nestjs.com/security/authentication.md so I can ask questions about it. queiro que implementes eso por fa pero vamos pro partes para ir dando el check en esto susteituye better auth"
- L2 (2026-12-05): "que viva en apps/api y la web lo consuma"
- Finding: apps/api `AuthModule` has use cases but no controllers or guard; only `AppController` exists, so the global guard only affects it (mark `@Public()`).
- Finding: better-auth lives only in apps/web (`lib/auth.ts`, `lib/auth-client.ts`, `app/api/auth/[...all]/route.ts`, 7 consumers).
- P1 decisions: session `absoluteTtl` 30d + `idleTtl` 7d (assumption: closest to better-auth's 7d sliding); `TRUSTED_ORIGINS` env (comma-separated) feeds `session.trustedOrigins` and `enableCsrfProtection`; `SignInWithPasswordUseCase` no longer creates a session (the package's `SignInService` does); Apple/sign-up use cases still create old-style sessions until P2/iOS part; legacy `Session` model/repository removed at P6.
- P1 caveat: `prisma migrate dev` NOT run: there is no prisma/migrations dir, so against a populated DB it would ask to reset. User must decide how to apply `auth_session`.
- P1 side effect reverted: `pnpm add` rewrote pnpm-workspace.yaml; restored with git checkout.
- L3 (2026-12-05): "pero no puedes usar la tabla sessions? o si o si se debe llamar asi?" — dropped the new `AuthSession` model and migration; `PrismaAuthSessionStore` maps onto `session` (token=hash, updatedAt=lastActiveAt, id=uuid). `touchSession` uses raw SQL. Store not yet exercised against a real DB (package ships `authenticationStoreContract()` for that, for the integration suite).
- P2 decisions: `LEGAL_VERSION` ('2026-09-26') duplicated in apps/api `domain/legal-consent.ts` from apps/web `features/legal/config.ts` (drift risk until the legal module is ported); password 8-128 chars (assumption: better-auth default); sign-up signs in immediately (email verification gating comes in P3); errors: 400 `{code:'LEGAL_CONSENT_REQUIRED'}`, 409 for existing email; `SignUpWithPasswordUseCase` no longer creates a session (Apple sign-in still does).
- P3 decisions: reuse existing `EmailService` (Resend, dev outbox) instead of adding `@nestjs/mail`; tokens stored in better-auth's `verification` table (id=sha256, identifier=`auth-token:<purpose>:<userId>`, value=JSON); `APP_URL` added to app config (default http://localhost:3000, required in production) and drives `/verify-email` and `/reset-password` links; with email configured, sign-up sends a link and opens NO session, sign-in of an unverified address answers 403 `EMAIL_NOT_VERIFIED` and re-sends the link (parity with better-auth `requireEmailVerification`/`sendOnSignIn`); verifying a link signs the customer in (parity with `autoSignInAfterVerification`); `POST /auth/email/verification` is public and always 202 (no enumeration); reset does not auto sign-in and ends all sessions; reset of an account without password (Apple-only) creates the credential account; emails are lowercased at the schema level.
- P3 known gaps: emails are Spanish only (web picked the locale from the Referer; the package handler has no request); token store and `touchSession` not yet exercised against real Postgres.
- P3 process note: running prettier over whole folders reformatted unrelated files; reverted with git checkout, format only touched files.
- P3 review findings: FIXED (HIGH, found by reviewer) `app.module.ts` never passed `emailVerification`/`passwordReset` options, so those endpoints would 500 in production while tests passed (test app configured them separately): now one `buildAuthenticationOptions()` used by app module and test helper, with its own spec; FIXED (LOW) sign-in timing leaked account existence: dummy hash verify on unknown user/no password; DEFERRED to P5: rate limiting + email-bombing + per-user token cap (endpoints not consumed by web until P6); OPEN decision for user: pre-account-hijacking via auto sign-in in `verify` (same as better-auth); NOTED: `findByEmail` is case-sensitive, mixed-case stored emails (e.g. Apple) will not find a reset target.
- L4 (2026-12-05): "quita el auto-login y sigue con la parte 4"
- P4 decisions: `<provider>` vs `<provider>-signup` names carry sign-up intent (sign-up login requires `?legalConsent=<LEGAL_VERSION>`); `ResolveOAuthAccountUseCase` links only when the local email is verified and the IdP email is verified, otherwise redirects to `${APP_URL}/login?error=<code>`; `API_BASE_URL` required when Google/GitHub configured; redirect URIs to register: `${API_BASE_URL}/auth/oidc/{google,google-signup,github,github-signup}/callback`; `auth.module.spec.ts` boots the real AuthModule wiring (it caught the missing `OidcController` registration).
- P4 known gaps: OIDC state/token stores not exercised against real Postgres; web must handle `/login?error=<code>` (P6).
