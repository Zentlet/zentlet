# Clean Code

## Principles

| Principle | Rule |
|-----------|------|
| SRP | Each function/module does one thing |
| DRY | Extract real duplication; reuse existing helpers |
| KISS | Simplest solution that works |
| YAGNI | No unused features, options, or abstractions |
| Boy Scout | Leave touched code cleaner, without changing behavior |

## Readability first

- Clarity over brevity: when two versions behave the same, choose the one with less mental effort. Never compress code to save lines.
- Names express business intent, not mechanism (`findRetriedCreation`, `belongsToAnotherUser`, not `concurrentWinner`, `check2`).
- Top-down flow: validate → prepare → execute → respond.
- Guard clauses instead of ternaries that hide an `if`; max two nesting levels.
- No long one-liner chains: split `toDomain(await load()) ?? "x"` into named steps.
- Extract a function only when it names a meaningful operation or removes duplication; inline one-line helpers.
- Return named result unions (`"deleted" | "not_found" | "has_dependents"`), never booleans mixed with codes.
- Consistency with existing project patterns beats personal preference.

## Naming

| Element | Convention |
|---------|-----------|
| Variables | Reveal intent: `userCount`, not `n` |
| Functions | Verb + noun: `getUserById` |
| Booleans | Question form: `isActive`, `hasPermission`, `canEdit` |
| Constants | `SCREAMING_SNAKE_CASE`: `MAX_RETRY_COUNT`, `HTTP_CONFLICT` |
| Handlers | Intent verbs from hooks (`save`, `remove`), `onX` for props |

If a name needs a comment, rename it.

## Functions

- Small (aim 5–20 lines), one thing, one level of abstraction.
- At most 3 parameters; group the rest in an options object.
- No hidden side effects; never mutate inputs.
- Inject time and randomness (`today`, id generators) as parameters in pure logic.

## Comments

- None in feature code; the code explains itself. Keep only required tool directives (lint disables with reason).
- Comments are a last resort for non-obvious constraints in shared infrastructure.

## Anti-patterns

| Don't | Do |
|-------|----|
| Comment every line | Delete obvious comments |
| Helper for a one-liner | Inline it |
| Factory/builder for two objects | Direct construction |
| Generic mapper/interface "for the future" | Plain typed function per boundary |
| `utils` file with one function | Put code where it is used |
| Deep nesting | Guard clauses |
| Magic numbers/strings | Named constants |
| God functions/components | Split by responsibility |

## Before editing a file

| Question | Why |
|----------|-----|
| What imports this file? | They may break |
| What does it import? | Interface changes ripple |
| Which tests cover it? | They must still pass or be updated |
| Is it shared (core/lib)? | Several features are affected |

Edit the file and every dependent in the same change; never leave broken imports or stale call sites.

## Refactoring

- Refactors never change behavior or flow; obvious bugs may be fixed, debatable ones are reported first.
- Add characterization tests before refactoring complex untested logic.

## Self-check before finishing

- Did exactly what was asked, nothing more.
- All affected files updated.
- Lint, typecheck, and relevant tests pass (and actually ran).
- Edge cases, empty and error states covered.
