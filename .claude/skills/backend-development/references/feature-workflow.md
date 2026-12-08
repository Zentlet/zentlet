# Feature workflow — from request to reviewed commit

## 1. Authorize and scope

- Investigation, explanation, review, and planning requests are read-only until a change is explicitly requested.
- Ask one focused question only for a real open product decision, then stop. Never invent requirements; mark assumptions as assumptions.
- Quote the user's exact strings, messages, and examples as the spec; do not paraphrase them.

## 2. Explore before writing

- Read the target module and its nearest sibling feature; copy its layout, naming, error mapping, and test style.
- Find existing helpers for shared state (the function every other command uses to add an entry) and reuse them with the same invariants (ordering, uniqueness, validation, normalization). Never re-implement that step with a different shape.
- Map who imports what you will change.

## 3. Size and track

- Small: outcome specified, location known, no high-risk item, and the work could be resumed from the request plus `git diff` alone. Work inline; no tracking artifacts.
- Large: fails that resume test (several sessions, external waits, separately delivered parts, requirements too long to survive context loss). Keep a feature document: header (objective, branch, test runner), `## Specs` (numbered `S#`, verbatim user strings), `## Tasks` (ID, linked `S#`, status, commit), `## Log` (original request verbatim first, then corrections, evidence, decisions).
- File count, line count, or a requested todo list never decides size.

## 4. Classify risk

A change is high risk when it touches:

1. Data or irreversible effects: migrations, changing or deleting stored data, persisted format changes.
2. Security: auth, permissions, credentials, secrets, guards, sandboxing.
3. Contracts others consume: changing or removing public API, CLI flags, config formats, exports, shared helpers whose existing callers you did not mention. Adding an optional field or endpoint is not.
4. Concurrency: locks, races, async ordering.
5. Delivery or environment: installers, release, CI, deploy, dependencies.
6. Untested: no test would catch a regression in what changes.

Close every change with `Risk: item N (reason)` or `Risk: none`. Before writing `Risk: none`, check whether the diff changes code that other untouched behavior also uses; if so, it is item 3.

## 5. Specs into failing tests

1. Turn each rule into one test at the cheapest level that proves it (`testing.md#scope`).
2. For every existing behavior the change touches, add one test proving its previous behavior holds.
3. Run them and observe RED for the expected reason (a missing class is not the rule failing — stub until the assertion fails).

## 6. Build inside-out

1. Domain: types, constants, typed errors, policies, ports.
2. Application: use case with input/output types.
3. Infrastructure: ORM adapter (mapping, known-error translation, owner scoping) and in-memory twin with identical guards.
4. Presentation: request schema with explicit limits, controller, response mapper, HTTP error mapper.
5. Wiring: register use cases and port bindings; export only what other modules consume.
6. Schema change: edit the schema, generate the migration with the ORM tool (`data-integrity.md#schema-changes`).

Start from the skill's `assets/nestjs-prisma/src/modules/note/` shape (adapt to the project's stack and existing conventions).

## 7. GREEN, then refactor

Make the tests pass with the simplest code, then refactor while green: names, guard clauses, duplication, layer placement. Review your own diff against the Hard Rules before calling it done.

## 8. Verify

Run, in order, and record each command with its observed result:

1. Typecheck (`tsc --noEmit` or equivalent).
2. Lint.
3. Focused specs.
4. Full unit suite.
5. Integration suite when persistence changed; e2e suite when wiring or boot changed.
6. Differential check when shared code changed: run each existing command or endpoint that shares it against the base commit (a scratch copy in `mktemp -d`, never committed) and against the change; any unrequested difference in output, errors, or status is a regression to fix and pin with a test.

When a command, option, endpoint, or message changes, update its help text and docs in the same change.

## 9. Porting parity

When moving behavior from an existing implementation (another app, framework, or service):

- Inventory the old contract first: routes, methods, status codes, body and error shapes, date serialization, ordering, limits, side effects (emails, notifications, background work).
- Write controller specs that assert the old contract on the new implementation; name them after the parity they prove.
- Record every intentional deviation explicitly; never let one slip in silently.
- Keep both paths until every caller has moved, then delete the old one in the same unit that moves the last caller (`refactoring-safety.md#strangler-pattern`).

## 10. Commit by work unit

- One commit per reviewable unit of behavior (about 400 changed lines as a planning heuristic, not a cap), with its tests and docs. Conventional Commits (`feat(scope): ...`, `fix(...)`, `refactor(...)`, `test(...)`, `docs(...)`).
- A refactor and a behavior change never share a commit.
- A unit naming a high-risk item gets its own commit so it can be reviewed alone.
- Follow the repository's branching policy; pushing, opening PRs, and merging are the user's decisions.

## 11. Independent review

- High-risk units get one independent review after their own checks pass: give the reviewer the specs, the base commit, and the diff, not your conclusions.
- Blockers get one correction batch fixing all of them, then one recheck limited to those blockers. Still failing → report it as a decision for the user instead of looping.

## 12. Close

Report the verified outcome, every failed, skipped, or pending check, the Risk line, and the next step.
