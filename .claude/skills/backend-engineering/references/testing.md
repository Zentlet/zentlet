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

## Test file organization

- **1-2 source files in a folder, each with its own spec**: colocate —
  `create-checkout.use-case.ts` next to `create-checkout.use-case.spec.ts`,
  same folder. No `__tests__/` for a single pair; that's a folder for a
  folder's sake (same test as `architecture.md#folder-organization`).
- **≥3 source files in one folder each growing their own `.spec.ts`**
  (typically `infrastructure/` with several repository adapters, or a
  `domain/` subfolder with several entities): move every spec for that
  folder into a sibling `__tests__/` folder, one file per source file,
  same base name. The folder stops being "half source, half spec" and
  both halves stay easy to scan.
- Never scatter specs so a directory listing is dominated by `.spec.ts`
  siblings interleaved with source — that's the concrete smell this rule
  prevents, not a stylistic preference.
- This mirrors the frontend convention already used in this repo
  (`apps/web` features keep tests under `__tests__/`) — the backend
  should not diverge without a reason.

## Repository & in-memory parity

This repo's use-case unit tests run against an `InMemory<Entity>Repository`,
never the real Prisma adapter — that's the correct test double per
`#scope`. But the double only proves anything if it actually behaves like
production:

- **CRUD-only method** (plain create/find/update/delete, no invariant):
  the use-case tests exercising it through the in-memory double are
  enough. No dedicated repository test needed.
- **Method encoding a business rule or concurrency guard** (a unique
  constraint, a conditional write, an ownership/optimistic-lock check —
  see `data-integrity.md`): the in-memory implementation **must replicate
  that exact semantic**, not a simplified always-succeeds version. A fake
  that skips the guard makes every use-case test pass while the real
  adapter still has (or could regain) the bug — false confidence, not
  coverage.
- When you add or fix such a method on the real adapter, update its
  in-memory twin in the same change, and write the regression test against
  the in-memory double so it fails if the guard regresses later.

**Precedent in this repo**: `TransactionListMemberRepository.transferOwnership()`
had a real race-condition bug, fixed with a conditional `updateMany` on the
Prisma adapter (`'transferred' | 'not_current_owner'`). The in-memory
adapter had to gain the identical conditional check — a naive in-memory
version that always returns `'transferred'` would let the use-case's
regression test pass without ever proving the fix. The unit test asserts
the `'not_current_owner'` outcome through the in-memory double; real
atomicity under concurrent requests still needs the DB-level guard,
proven separately per `#concurrency-testing` and `data-integrity.md`, not
by this unit test.

## External integrations

Fake the boundary, never call the real third party in tests. This repo's
`FakeCaptchaVerifier` (in `testing/auth-test-app.ts`) is the pattern:
implement the same port the real provider implements, make its behavior
controllable (`captcha.isEnabled = true`), and inject the fake in the test
app. Don't special-case "if NODE_ENV is test" inside the real provider.
