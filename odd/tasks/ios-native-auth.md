# iOS native auth against apps/api (bearer tokens)

Objective: the iOS app signs in against `apps/api` with the `@nestjs/authentication` token flow ("Issue tokens to the mobile app") instead of the nonexistent Better Auth routes. Branch: `chore/migrate-turborepo` (no new branches). Delivery: ask-on-risk. Test runners: `pnpm --filter @zentlet/api test` + `typecheck` (API); `swift test` in `apps/ios/ZentletKit` is NOT run (user: no heavy runs during the iOS migration).

## Specs

- S1 "dale, arrancá por el auth en la API y en iOS" — native auth end to end: API side and iOS side.
- S2 "revisa la doc de nestjs porque ya consideró eso" — follow https://docs.nestjs.com/security/authentication.md "Issue tokens to the mobile app": `accessToken` (JWT, `ttl: '15m'`), `JwtBearerProvider` reading `Authorization: Bearer`, `TokenService.issue/refresh/revoke`, single-use refresh tokens with family revocation on reuse. Cookie sessions for the web stay unchanged (`SessionAuth` order 0, bearer order 1).
- S3 Captcha for native routes (user choice): "Rate limits only (Recommended)" — no Turnstile on native token routes; keep the per-IP and per-email limits the cookie routes use (same protection as `POST /auth/apple`).
- S4 API routes (assumption, shaped after the doc and the existing cookie routes): `POST /auth/token` (email/password, optional `secondFactor: { code | recoveryCode }`), `POST /auth/token/sign-up` (header `x-legal-consent`), `POST /auth/token/refresh`, `POST /auth/token/revoke`, `POST /auth/apple/token` (native Apple, returns tokens). `GET /me` and `DELETE /me` accept bearer tokens; `DELETE /me` with a bearer also revokes every refresh token of the user.
- S5 Refresh tokens persist in Postgres (`RefreshTokenStore` on Prisma). Schema change only; the migration is run by the user (`prisma migrate dev --name <name>`), never hand-written.
- S6 `JWT_SECRET` (>= 32 chars) required in production; outside production a per-process random secret is used when absent.
- S7 iOS: `RemoteAuthRepository` uses the S4 routes; access + refresh token in Keychain; one automatic refresh and retry on 401; sign-out revokes the refresh token; `currentUser` reads `GET /me`; delete account uses `DELETE /me`; MFA-required surfaces as a typed error the UI can ask a code for.

## Tasks

- [x] T1 S2,S3,S4,S6 API: JWT config, `JwtAuth` provider, `TokensController` (+ Apple token route), `/me` bearer support, tests — inline. Risk: item 2 (auth), item 3 (new public routes; `/me` behaviour for cookies must stay identical). RED 16/17 → GREEN; full suite 188 files / 1387 tests; lint clean; typecheck: only the 3 pre-existing turnstile spec errors. Independent verifier: no blockers (S1–S6 PASS, S5 DB proof pending). Advisory fixed: MFA disable now also revokes refresh tokens (RED → GREEN). Full suite 1388 tests.
- [x] T2 S5 API: `PrismaRefreshTokenRepository` + Prisma models `RefreshToken`, `RefreshTokenRevocation` — inline. Risk: item 1 (new tables), item 4 (compare-and-set on `markRefreshTokenUsed`). Written; `pnpm --filter @repo/database build` regenerated the client. No FK to `user` (the package contract test uses arbitrary user ids; account deletion revokes via `TokenService.revokeAll`). Contract test `apps/api/test/refresh-token-store.e2e-spec.ts` (package `authenticationStoreContract`, concurrent) skips without DATABASE_URL: pending until the user runs the migration.
- [x] T3 S7 iOS: remote auth repository, token store with refresh, DTOs, error mapping — inline. Risk: item 2, item 6 (no runnable test: `swift test` not run by request). Written: `SessionCredentials` actor (single-flight refresh, one Keychain item), `APIClient` renew-before-expiry + one retry on 401, `RemoteAuthRepository` on `/auth/token/*` and `/me`, auth error codes + Spanish strings, README. 13 tests in `RemoteAuthTests.swift` written, NOT run (no `swift test`/`swift build` by request): compile and behaviour unverified.
- [x] T4 S7 iOS: MFA code prompt + Sign in with Apple (`ASAuthorizationAppleIDProvider` with nonce → `POST /auth/apple/token`) — inline. Written: `AuthRepository.signIn(…secondFactorCode:)` + `signInWithApple`, `SessionViewModel.pendingSecondFactor`, `SecondFactorView`, Apple button (remote mode only, sign-up needs the terms toggle), Spanish strings, README. 4 view-model + 2 remote tests written, NOT run. Pending outside code: Sign in with Apple capability in Xcode, `APPLE_BUNDLE_ID` on the API. Recovery codes not offered on iOS.

Route evidence: no Writer trigger (iOS depends on the API contract; units are sequential), so all inline.

## Log

- L1 (2026-12-08) User: "dale, arrancá por el auth en la API y en iOS"
- L2 (2026-12-08) User: "revisa la doc de nestjs porque ya consideró eso" → dropped the idea of reusing the `sid` session token as a bearer; follow the package's token flow.
- L3 (2026-12-08) User chose "Rate limits only (Recommended)" for native captcha.
- L4 Evidence: `SessionService.tokenFrom` reads only the cookie; `JwtBearerProvider[PROVIDER_INIT]` throws without module `accessToken` (so the secret must always exist); `TokenService` needs a `RefreshTokenStore` (in-memory default refused in production); requests without `Origin`/`Sec-Fetch-Site` pass CSRF checks; iOS `RemoteAuthRepository` targets Better Auth `/api/auth/*` routes that apps/api does not serve.
- L5 (2026-12-08) Engram mirror pending: auto mode could not review `mem_save` (a hook changes its input).
- L6 Decisions: native routes reuse the cookie routes' rate-limit names (`sign-in`, `sign-up`, `apple-sign-in`) so web and native share buckets; `auth_time` and `amr` are set at issue time (TokenService does not set `auth_time`) and are locked across refresh, so `DELETE /me` freshness uses `auth_time`; `/auth/apple/token` also accepts `secondFactor`; existing cookie `/auth/apple` left unchanged.
- L7 Verifier advisories kept as known: captcha bypass on native routes is by design (S3; sign-up has no per-email limit); no FK from `refresh_token.userId` (rows outlive deletion until the sweep, revoked); `DELETE /me` revokes tokens after deleting the account (a store failure there answers 500 for an already deleted account); the random fallback secret applies to any non-production deploy (staging needs `JWT_SECRET`); a revoked device keeps its access token up to 15 minutes.
- L8 Risk found in T3: iOS decodes `User.id` as `UUID`; users created by Better Auth may have non-UUID ids, which would fail to decode on iOS. Not fixed (out of scope); needs a decision.
