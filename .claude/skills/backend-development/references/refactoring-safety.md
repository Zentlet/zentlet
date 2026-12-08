# Safe refactoring

A refactor changes structure without changing observable behavior. When a diff also fixes a bug or changes a response, split it into its own commit so a later failure points at one kind of change.

## Characterization tests first

Before moving untested behavior, pin current behavior with tests through the public interface, even when it looks wrong. Fix the bug afterwards, separately. Existing behavior-level tests already are characterization tests: make sure they pass before and after.

## Strangler pattern

For modules too large or risky to replace at once: build the new path beside the old one, route new or low-risk callers first, migrate the rest incrementally, and delete the old path in the same unit that moves its last caller. Two parallel implementations never become permanent.

## Verify against the whole suite

Running only the edited spec proves the new code does what you intended, not that callers still work. A refactor is done only after typecheck and the full suite pass.

## Flag-gate risky cutovers

For a live, high-traffic path where a regression is expensive to detect, gate the new path behind the project's feature-flag mechanism. Do not wrap every small refactor in a flag.

## Lessons that generalize

- "This looks unused" is a hypothesis, not a finding. A decorator on an abstract base class can be load-bearing: removing it can delete the constructor metadata the DI container needs, breaking every subclass at runtime. Only the test suite turns the hypothesis into a fact.
- A `.service.ts` file with a DI decorator is not proof of correct placement; check it against `domain-driven-design.md#service-placement`. A dependency-free injectable wrapping pure functions becomes plain domain functions; a one-caller service is inlined.
- The same rule produces opposite, equally correct outcomes: a folder with four independent sub-concepts splits; a folder with one cohesive concept stays flat. Re-checking and changing nothing is a valid result.
- Refactors must not change flow or behavior. Fix clear bugs found along the way in a separate commit; report debatable ones instead of changing them.
