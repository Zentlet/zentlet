# Safe refactoring protocol

A refactor changes internal structure without changing observable
behavior. The moment a diff also fixes a bug or changes a response, it's
no longer "just a refactor" — split it into its own commit so a test
failure tells you which kind of change caused it.

## Characterization tests before touching legacy code

Before refactoring a module with no test covering the behavior you're
about to move, write a characterization test first: a test that pins
*current* behavior, even if that behavior looks wrong. Fixing the bug is
a separate, explicit step after the refactor lands — mixing "I moved this"
with "I also fixed this" in one diff makes it impossible to tell, from a
later regression, which change caused it.

If the module already has tests that exercise the behavior through its
public interface (per `testing.md`'s "through behavior, not internals"),
those already are your characterization tests — don't write new ones,
just make sure they pass before and after.

## Strangler pattern for large modules

When a module is too large or too risky to replace in one change: build
the new path beside the old one, route new or low-risk callers to it
first, migrate the remaining callers incrementally, delete the old
implementation only once its last caller has moved. Never leave two
parallel implementations of the same behavior indefinitely — the
strangler pattern has an end date, not a permanent fork. If after
migrating every caller the old path is dead code, delete it in the same
work unit that moved the last caller — don't leave that cleanup "for
later".

## Verify against the whole suite, not just the touched spec

A refactor's entire premise is that nothing observable changed. Running
only the spec file you edited proves your new code does what you
intended — it proves nothing about whether you broke a caller elsewhere.
Execution Step 6 (`tsc --noEmit` + the relevant suite) means the full
suite here, not the narrowest one that passes.

## Gate risky refactors behind a flag, not a big-bang deploy

For a refactor on a live, high-traffic code path where a regression would
be expensive to detect after the fact, gate the new path behind this
repo's existing feature-flag module (`resolve-feature-flag`) instead of
cutting over everyone at once. Reserve this for genuinely risky changes —
wrapping every small refactor in a flag is its own form of
over-engineering (Hard Rule 6).
