# Testing

## Scope

- **Unit**: pure logic or a class with few collaborators, those
  collaborators faked by hand. No framework bootstrap needed. Example:
  `rate-limit.service.spec.ts` constructs `RateLimitService` directly with
  fake `KvService`/`PrismaService`/`Logger`.
- **Integration**: a real adjacent dependency (a real test DB), to prove
  the mapping/query itself is correct — not the business rule around it.
- **E2E**: the real Nest app, hit over HTTP with `supertest`. Example:
  `abuse-protection.spec.ts` builds the actual app and asserts on real
  responses (status, body, headers) across the full guard chain.

## Testing business rules: through behavior, not internals

Assert on the public interface's observable outcome (HTTP status, body,
headers, persisted state) — never on whether a private method was called
with certain arguments. `abuse-protection.spec.ts` proves the per-email
rate limit by sending real sign-in requests and checking the 429, not by
calling `EmailRateLimitGuard.keyFor()` directly. A test that only pins an
internal implementation detail breaks on every harmless refactor and
proves nothing about behavior.

## Concurrency testing

A mocked unit test cannot prove real atomicity — it proves the code *calls*
the store correctly, nothing about what happens when two real requests
race. Atomicity is proven by the primitive used (a Lua script, a DB
upsert — see `references/data-integrity.md`), not by a test that asserts
a mock was invoked twice. Only write a concurrency test when you can
actually simulate two interleaved operations against something with real
(or realistically faked) race potential; otherwise it's noise that looks
like coverage.

## External integrations

Fake the boundary, never call the real third party in tests. This repo's
`FakeCaptchaVerifier` (in `testing/auth-test-app.ts`) is the pattern:
implement the same port the real provider implements, make its behavior
controllable (`captcha.isEnabled = true`), and inject the fake in the test
app. Don't special-case "if NODE_ENV is test" inside the real provider.
