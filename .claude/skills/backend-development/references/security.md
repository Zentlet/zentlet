# Security

## Input validation

- Validate shape and format at the boundary with a schema per route (body, params, query), with explicit limits on every string length and array size.
- Cap request body size globally and per route that accepts large payloads.
- Re-validate security-relevant values at the point of use when they can arrive by another path (background jobs, internal calls, webhooks) that skips the HTTP pipeline.
- Parse untrusted JSON (stored or received) with a schema; never cast it.

## AuthN vs AuthZ

- Authentication (who) is a global guard; routes opt out explicitly (`@Public()`), never opt in.
- Authorization (may this identity do this) lives in the use case or domain policy, scoped by the acting user id carried in the input.
- Scope every owned-resource query by owner (`where: { id, userId }`), through repository methods named for it (`findOwned`, `updateOwned`, `deleteOwned`).
- Answer "not found" for resources owned by someone else, so ids cannot be probed for existence.
- Re-check authorization at write time: the write itself carries the condition (`updateMany where ownerId = actor`) and returns a named outcome (`'not_owner'`). A read-then-write check alone loses to a concurrent role change — see `data-integrity.md#conditional-writes`.
- Client-generated ids are allowed for idempotent creates, but an id owned by another user is a conflict, never an overwrite.

## Secrets and machine-to-machine endpoints

- Cron, webhook, and internal endpoints are protected by a dedicated guard: compare `Authorization: Bearer <secret>` with a timing-safe comparison of equal-length buffers; a missing secret configuration rejects everything (fail closed); answer 401 without detail.
- Verify webhook signatures with the provider's scheme over the raw body; keep the raw body available for those routes.
- Secrets come from validated configuration, never from code or logs.

## Sessions and tokens

- Never log a raw session token, password, API key, or full account number, at any level. Log a derived, non-reversible fragment when correlation is needed.
- Expire sessions and one-time tokens server-side. Store only hashes of invite/reset tokens.

## Rate limiting and abuse

- Limit by the dimension an attacker controls (IP) and, for actions aimed at a victim (password reset, verification email, invites), also by the target (email).
- A request that fails validation does not consume the victim's rate-limit allowance.
- Order guards cheap → expensive: rate limit before a third-party captcha call.
- Responses must not reveal whether an account exists: return the same status and body either way.
- Rate-limit counters must be atomic (`data-integrity.md#race-conditions`).

## Sensitive data in storage

A cache or rate-limit key is stored data. Raw emails or IPs as key text are an accepted tradeoff only with short TTLs and no compliance requirement; when one appears, hash the identifying part as a deliberate, confirmed contract change.

## External providers (OAuth, captcha, payments, messaging)

- Verify outcomes server-side with the provider; never trust a client-asserted result.
- Decide fail-open vs fail-closed per action (`error-handling.md#fail-open-vs-fail-closed`). A dependency that is the security control fails closed.
- Fake providers in tests by implementing the same port; never branch on the environment inside the real adapter.

## Output

- HTML built for emails or pages escapes every interpolated user value (names, descriptions); prefer a template engine with auto-escaping over string concatenation.
- Error responses never include stack traces, SQL, or provider payloads.
