# Security

## Input validation

Validate at the boundary (a Pipe/zod schema on the DTO) for shape and
format. Re-validate anything security-relevant again at the point of use
if an attacker-controlled value reaches it directly (don't trust that a
Pipe ran on every path a value can arrive by — direct service calls,
background jobs, etc. skip HTTP Pipes entirely).

## AuthN vs AuthZ

- **Authentication**: who is this request from? (session, token, API key)
- **Authorization**: is this identity allowed to do *this*? Keep the two
  decisions separate — a Guard that checks "logged in" is not the same
  Guard that checks "owns this resource".

## Guards and access policies

A Guard either lets the request through or stops it before any handler
code runs — see `references/nestjs.md#request-lifecycle`. Guards compose:
`@UseGuards(RateLimitGuard, CaptchaGuard, EmailRateLimitGuard)` runs in
that order, and each must pass for the next to run. Order guards so a
cheap check (rate limit by IP) runs before an expensive one (captcha
verification against a third party) — don't pay for the expensive check
on traffic the cheap one would have already rejected.

## Sessions and tokens

- Never log a raw session token, password, or API key — not even at debug
  level. If a value must appear in a log for correlation, log a derived,
  non-reversible fragment (see `references/observability.md`).
- Expire sessions/tokens server-side; don't rely on the client to discard
  them.

## Rate limiting

See `references/data-integrity.md` for the atomicity half (how the counter
itself must behave under concurrency). The security half:

- Rate-limit by the dimension an attacker actually controls (IP) *and*, for
  anything that can be aimed at a specific victim (password reset,
  verification email), also by the target (email) — one dimension alone
  lets the other be abused. This repo's `RateLimitGuard` (IP) +
  `EmailRateLimitGuard` (email) is the concrete pattern.
- Don't let a failed-validation request (invalid email, missing field)
  consume a victim's rate-limit budget silently — a null `keyFor()` means
  "nothing to count", not "count anyway as a fallback".

## Abuse and enumeration protection

Don't let a response reveal whether a given email/account exists (e.g.
"email already registered" vs a generic 202 for a password-reset request
that's sent either way). Check this repo's `abuse-protection.spec.ts` for
the expected shape of these responses before adding a new auth endpoint.

## Sensitive data in storage

A value used as a cache/rate-limit *key* is still stored, even if briefly.
This repo currently stores raw emails/IPs as literal key text in the
rate-limit store — flagged as a known, accepted tradeoff (short TTL, no
compliance requirement raised yet), not silently changed. If a compliance
requirement appears, hash the identifying part before using it as a key,
and treat that as a deliberate decision to confirm with the user — not a
reflexive "security best practice" edit, since it changes an existing
contract (see `references/example-refactor.md`).

## External providers (OAuth, captcha, payment)

- Verify server-side. Never trust a client-asserted identity/outcome
  (e.g. "captcha passed") without the provider confirming it to your
  server directly.
- Treat a provider being down as an explicit decision point: fail-open
  (let the request through, log it) or fail-closed (reject), chosen per
  how sensitive the gated action is — see `references/error-handling.md`.
