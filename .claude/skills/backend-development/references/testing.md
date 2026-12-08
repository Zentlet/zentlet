# Testing

## Scope

| Level | Proves | How |
|---|---|---|
| Domain policy | Pure rules | Plain function calls, no doubles |
| Use case (unit) | Business rules and orchestration | Construct by hand: `new CreateNoteUseCase(new InMemoryNoteRepository())`; no DI container |
| Controller (HTTP) | Routing, auth, validation, status codes, response shape, error mapping | Real framework pipeline built with a test app builder, in-memory adapters bound to the ports, requests through an HTTP client |
| Integration | ORM adapter queries, mappings, constraints | Real test database, separate config and command, excluded from the default run |
| E2E | The fully wired app boots and critical paths work | Real root module, separate config |

Push each rule to the cheapest level that proves it. Do not duplicate a use-case rule test at HTTP level; the controller spec proves the mapping, not the rule again.

## Test through behavior

- Assert observable outcomes through the public interface: return value, thrown domain error type, HTTP status + body + headers, persisted state read back through the repository, calls recorded by a recording adapter.
- Never assert that a private method was called. A test pinned to internals breaks on harmless refactors and proves nothing.
- Each test asserts every observable effect of its rule (response and persisted state and side effect), and covers each case the rule itself names.
- Test names state the rule in business language: `returns the existing note without creating it again when the same user retries the id`.

## Test-first discipline

- One RED test per requested rule, observed failing for the right reason before implementing.
- For every existing behavior the change touches (shared options, parsers, helpers, validation), add one test proving its previous behavior still holds.
- Bug fix: reproduce with a failing test first, then fix.

## In-memory adapters

- Each repository port has an in-memory adapter that extends the same abstract class, used by use-case and controller specs.
- CRUD-only methods: a plain map is enough.
- Methods encoding a rule or guard (unique id, owner condition, foreign-key restriction, conditional transfer) must replicate that exact semantic. A fake that always succeeds makes the use-case test pass while the real adapter may still be wrong.
- Fix or add such a guard in the ORM adapter and its in-memory twin in the same change, with a regression test through the in-memory double.
- Expose test-only setup on the in-memory class (`referenceFromRecord(id)`) instead of reaching into its state.
- Simulate races by subclassing the in-memory adapter and overriding one read (`class RepositoryWhoseReadMissesAConcurrentCreation`) to drive the recovery path deterministically.
- Real atomicity under concurrency is proven by the DB primitive plus an integration test, not by a mocked unit test asserting calls.

## Doubles for other ports

- Cross-module ports: in-memory adapter (`InMemoryStockReservationAdapter`) or recording adapter (`RecordingNotifierAdapter` with a public `sentNotices` array).
- External providers: a fake implementing the same port, behavior controllable from the test (`fake.isEnabled = true`). Never branch on `NODE_ENV` inside the real adapter; never call a real third party.
- Logger: a fake logger that records entries when the log itself is the asserted behavior; otherwise a no-op.

## Fixtures

- Small builder functions with overrides: `storedNote({ id, userId, ...overrides })`, `createBodyFor(userId)`.
- Fixed dates and constant ids (`const NOTE_ID = '5b3c…'`); no `Date.now()`-dependent assertions.
- Each test builds its own state in `beforeEach`; close the app in `afterEach`.

## File organization

- Use-case folder: spec colocated with its use case (`create-note.use-case.spec.ts`).
- Presentation and any folder where ≥3 sources each have a spec: specs in a sibling `__tests__/` with the same base names.
- Never interleave a growing set of specs with sources in one listing.
- Shared test infrastructure (HTTP test app builder, shared fakes) in `shared/testing/`.

## Suites and claims

- Run the focused spec while iterating, then the full unit suite, then integration and e2e suites when their area changed.
- Integration suites run against a separate `_test` database created and migrated by their own command, serially. Never point them at a development database.
- Never claim a suite passed unless that exact command ran and its output was observed. A default test command that excludes integration files does not prove integration coverage.
- Keep scratch state (temp dirs, HOME, caches) outside the worktree in `mktemp -d` directories.
