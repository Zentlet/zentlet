# Error handling and layering

Errors are mapped once per layer, inward out. A raw ORM, cache, or provider error never reaches the client.

| Layer | Does | Shape |
|---|---|---|
| Domain | Defines one error class per business failure | `class NoteNotFoundError extends Error` with `name` set and a message carrying the id; no HTTP knowledge |
| Application | Throws domain errors; translates adapter result unions into them | Framework-free |
| Infrastructure | Catches known DB/provider failures and returns named results (`'id_taken'`, `'has_dependents'`, `null`); logs and rethrows unknown ones | Structured log `{ err, <ids> }`, event `<module>.<operation>_failed` |
| Presentation | Maps domain errors to HTTP once per module; rethrows anything unknown | `rethrowAs<Module>HttpException(error): never` used as `.catch(...)` on the use-case call |

## Infrastructure mapping

- Recognize DB failures by code through shared helpers (`isUniqueViolation`, `isForeignKeyViolation`, `isRecordNotFound`), never by message text.
- Unique violation on create → `'id_taken'` / `'already_exists'`. Foreign-key violation on delete → `'has_dependents'`. Zero affected rows on a scoped update/delete → `null` / `'not_found'`.
- Anything else: log with structured context and rethrow; the framework turns it into 500.

## Status mapping

Pick one convention per project and keep it. Default:

| Situation | Status | Body |
|---|---|---|
| Request shape invalid | 422 | `{ message: "<path>: <issue>" }` from the first schema issue; a fixed message when the issue has no path |
| Business limit reached | 422 | `{ message: "<Entity> limit reached" }` |
| Not authenticated / bad machine secret | 401 | `{ message: "Unauthorized" }` |
| Authenticated but not allowed (owner-only action on a visible resource) | 403 | stable message |
| Missing or owned by someone else | 404 | `{ message: "<Entity> not found" }` |
| Id taken by another owner, still referenced, state conflict | 409 | stable message |
| Idempotent create replay | 200 (first creation 201) | the entity |
| Delete succeeded | 204 | empty |
| Rate limited | 429 | `Retry-After` header |
| Unmapped failure | 500 | generic; treat as a bug — something should have mapped it |

Messages are contract: clients may branch on them. Change them like any API contract (`api-contract-design.md#error-contract`).

## Fail-open vs fail-closed

Decide explicitly when a dependency is down:

- Fail-open (proceed, log loudly) when blocking everything is worse than the degraded risk — a rate-limit store outage letting requests through uncounted.
- Fail-closed (reject) when the dependency is the security control — captcha, signature, or auth verification.

Optional infrastructure (cache, analytics, error tracking) always degrades to a working no-op path.
