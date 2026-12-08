# API contract design

A contract is anything a client depends on without seeing the source: routes, request and response fields, status codes, pagination format, error messages or codes, date formats. Changing the domain model is free; changing any of these is not.

## DTOs

- Request bodies are validated by a schema in `presentation/http/schemas/`; the inferred type (`CreateNoteBody`) is the controller's parameter type.
- Responses are built by an explicit mapper (`toNoteResponse(note): NoteResponse`) in presentation. Dates serialize as ISO strings; internal fields are omitted deliberately, not by accident.
- Never return a domain entity or ORM row directly, even when the shapes match today.
- The controller passes the acting user id from the session into the use-case input; clients never send it.

## Request limits

Every string has a max length, every array a max size, ids a format (UUID). Keep the limits as one named object next to the schema.

## Pagination

Every list over a growing collection returns a bounded page. Default to cursor + limit (`{ items, nextCursor }`); offset degrades on large tables. Use one convention across the whole API.

## Status semantics

- Create: 201; idempotent replay of the same create: 200 with the same body.
- Delete: 204. Update: 200 with the updated resource.
- Errors per `error-handling.md#status-mapping`.

## Versioning

Version a route or payload only when an existing consumer needs the old behavior while a new one needs different behavior. Never version "in case".

## Backward compatibility

- Additive and safe: new optional field, new endpoint, new enum value clients can ignore.
- Breaking: removing or renaming a field, narrowing a type, changing a status code's meaning, changing existing enum values or error messages. Ship the new shape beside the old, give consumers a migration path, remove the old shape in a later change.

## Idempotency

A mutating endpoint a client can retry needs a naturally idempotent write (client-generated id) or an idempotency key that is part of the documented request (header or body field). Mechanism: `data-integrity.md#idempotent-creates`.

## Error contract

Clients need a stable message or code they can branch on. Keep one error body shape across the API (`{ message }`, optionally `{ code, message }`); treat wording changes as contract changes.
