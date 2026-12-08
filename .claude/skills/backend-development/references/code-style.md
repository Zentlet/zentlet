# Code style — written for whoever maintains it

When two versions behave the same, pick the one that costs the reader less effort, without adding abstractions. Consistency with the project's existing patterns comes first.

## Naming

- Names express business intent, not mechanism: `findRetriedCreation`, not `concurrentWinner`; `belongsToAnotherUser`, not `check2`.
- A name earns its length from what it must disambiguate: `amount` beside three other amounts is a bug waiting to happen (`amountCentsChargedByProvider`); `i` in a two-line loop is fine.
- Functions: verb + noun (`findOwned`, `scheduleCheck`). Booleans: question form (`isLeavingList`, `hasTransactions`, `canManage`). Constants: `SCREAMING_SNAKE_CASE`.
- Use-case dependency fields are `<entity>Repository` or the port's capability name (`stockReservation`, `totalsRecalculator`).
- A name that needs a comment gets renamed. Encode non-obvious decisions in the name (`nextDueDateReadBeforeThisRun`, `maxOneOptimisticRetry`).
- Never name a variable, log field, or error after data it must not leak (password, token, card number, raw secret).
- Test doubles are named for the behavior they simulate (`RepositoryWhoseReadMissesAConcurrentCreation`).

## Comments

Zero comments in source. Rename, extract, or restructure until the code says it. Only tool directives that are strictly required (a lint suppression with no alternative) survive.

## Flow

- Top-down: validate → prepare → execute → respond.
- Guard clauses and early returns instead of nesting; at most two nesting levels.
- No ternary that hides an `if` with side effects or business meaning; use a guard clause.
- No long one-liner chains: `toDomain(await repo.find(id)) ?? fallback` becomes separate named steps.
- Every `if` uses braces, even single-line.
- Extract a function only when it names a meaningful operation or removes real duplication. No helper for a one-liner, no `utils.ts` holding one function, no factory for two objects.

## Types

- Honest types: `T | null` for zero-or-one, never `T[]` iterated once.
- Repository and port methods that can fail in expected ways return named result unions (`'deleted' | 'not_found' | 'has_dependents'`, `Note | 'id_taken'`), never a boolean mixed with codes and never a thrown ORM error.
- Inputs and outputs are named types (`CreateNoteInput`, `CreateNoteOutput`); no anonymous inline objects at layer boundaries.
- No `any`; narrow `unknown` explicitly. No type assertions on untrusted data — parse it with a schema.

## Imports

External packages first (alphabetical, inline `type` modifier for mixed imports), one blank line, then relative imports ordered by depth: furthest `../` first, `./` last. Use `import type` when the whole import is types.

## Functions

Small, one level of abstraction, one responsibility, few arguments (an input object beyond three). Do not mutate inputs. Size is a signal to check, not a hard cap: never split a clear sequential flow just to hit a line count.

## Before editing a file

Ask who imports it, what it imports, which tests cover it, and whether it is shared. Edit the file and every dependent in the same change; never leave broken imports or stale callers.
