# API contract design

A contract is anything a client — the web app, a mobile client, a webhook
consumer — depends on without seeing your source: route shape, request
and response DTO fields, status codes, pagination format, error codes.
Changing the internal domain model is free; changing any of these is not.

## DTOs are never the domain model

A controller's request/response DTO is a separate type from the domain
entity it's built from, mapped explicitly at the boundary. This is what
lets the domain evolve (rename a field, split a value object) without
breaking clients — see `domain-driven-design.md#entities-vs-persistence`
for the same reasoning applied to persistence. If a DTO and its domain
entity happen to have identical shape today, that's a coincidence, not a
reason to reuse the same type across the boundary.

## Pagination convention

This repo already settled on cursor + limit
(`ListTransactionsInput.cursor`/`limit`) over page/offset — see
`performance.md#pagination` for why. A new list endpoint uses the same
shape; introducing offset pagination for one endpoint because it felt
simpler creates two conventions a client now has to special-case.

## Versioning

Version a route (`/v2/...`) or a payload shape only when an existing
consumer needs the current behavior preserved while a new one needs
different behavior. Don't version an endpoint that has exactly one
consumer "in case it needs it later" — that's Hard Rule 6 (YAGNI) applied
to contracts, not just code.

## Backward compatibility

Additive changes are safe: a new optional field, a new endpoint, a new
enum value a client can ignore. Breaking changes — removing or renaming a
field, narrowing a type, changing what a status code means, changing an
enum's existing values — need a deprecation window: ship the new shape
alongside the old, give consumers a path to migrate, remove the old shape
in a separate, later change. See `deprecation-and-migration` for the
general process; this file is about recognizing which contract changes
require it.

## Idempotency at the boundary

Any mutating endpoint a client can retry (timeout, double-submit, a
webhook redelivery) needs either a naturally idempotent write or an
idempotency key the client sends and the server checks —
`data-integrity.md#idempotency` covers the internal mechanism. This note
is about the contract side: the key must be part of the documented
request shape (header or body field), not an implementation detail the
client can't actually provide.

## Error contract

`error-handling.md` covers internal error layering and HTTP status
mapping. The external-facing concern is separate: clients need a stable
error code or shape they can branch on (`"error": "RATE_LIMITED"`), not a
free-text message that's free to change wording at any time and silently
break a client's `if (message === ...)` check.
