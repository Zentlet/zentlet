# Worked example: rate-limit guards (apps/api/src/modules/auth/presentation/guard)

Real refactor done in this repo. **This illustrates the Hard Rules — it is
not itself a universal rule.** Where a choice here was genuinely a close
call (see "Template Method" below), that's called out explicitly; don't
cite the specific numbers in this file (two subclasses, two files) as a
general threshold.

## Before

- `rate-limit.guard.ts` had the metadata type, the decorator, the rate-limit
  algorithm, and two concrete behaviors (by IP, by email) all in one file.
- `keysFor()` returned `string[]`, but every real case produced 0 or 1 keys.
- `CAPTCHA_HEADER`, `CAPTCHA_METADATA`, `RATE_LIMIT_METADATA` were each a
  local `const` duplicated across the files that needed them.
- `this.reflector.get(METADATA, context.getHandler())` only ever looked at
  method-level metadata.

## After

- `rate-limit.types.ts` — the `RateLimitRule` type and the `@RateLimit()`
  decorator (Hard Rule 1/2: these two belong together conceptually).
- `base-rate-limit.guard.ts` — abstract `BaseRateLimitGuard`: the one
  algorithm (read metadata, hit the counter, build the 429). Declares
  `protected abstract keyFor(rule, request): string | null`.
- `rate-limit.guard.ts` / `email-rate-limit.guard.ts` — one concrete guard
  each, implementing only `keyFor`. This is Template Method (Hard Rule 3) —
  but see `references/architecture.md#duplication`: two subclasses is a
  thin justification on its own. It held here because the rule type
  already carries a `byEmail` flag anticipating more dimensions, not
  because two occurrences alone earn inheritance.
- `keyFor` returns `string | null` instead of `string[]` (Hard Rule 4): the
  domain never has more than one key, so the type now says so — no `for`
  loop pretending otherwise.
- `auth.constants.ts` — `CAPTCHA_HEADER`, `CAPTCHA_METADATA`,
  `RATE_LIMIT_METADATA`, `LEGAL_CONSENT_HEADER`, `MAX_EMAIL_LENGTH` in one
  place. Module-shared, per `references/architecture.md#constants`: these
  have more than two real consumers across guards and controllers in this
  module, which is why centralizing them was warranted — not merely "used
  in two files". A zod schema built *from* a constant (`emailShape`) stays
  next to its guard — it's derived validation, not a constant.
- `this.reflector.getAllAndOverride(METADATA, [handler, class])` — see
  `references/nestjs.md`'s Guard note: defends against someone later
  moving the decorator to the controller class without anyone remembering
  to update the guard.

## A mistake caught by the test suite

`@Injectable()` was removed from the abstract `BaseRateLimitGuard` as a
"nit" (looked like an unused decorator on a class never instantiated
directly). Running the suite broke 61 of 64 tests:

```
TypeError: Cannot read properties of undefined (reading 'get')
  at RateLimitGuard.canActivate (base-rate-limit.guard.ts:25:33)
```

Reason: TypeScript only emits constructor-parameter metadata
(`design:paramtypes`, which Nest's DI reads) for a class that carries at
least one decorator. The concrete guards don't redeclare a constructor —
they inherit the base's — so removing `@Injectable()` from the base deleted
the metadata Nest needed to inject `Reflector` and `RateLimitService`.

Lesson for Hard Rule 0 (judgment over reflex) and Execution Step 6: a
decorator that looks ornamental on an abstract class can be load-bearing
for the framework's DI. "This looks unused" is a hypothesis, not a
finding — the test suite is what turns it into one. Don't report a change
done before running it.

## Worked example: service placement (apps/api/src/modules/transaction)

Real refactor, done after `domain-driven-design.md#service-placement` was
added. Two `.service.ts` files existed before that section had a concrete
test to check them against.

### Before

- `application/services/invite-token.service.ts` — `InviteTokenService`,
  an `@Injectable()` class with **zero constructor dependencies**, wrapping
  two pure crypto functions (`generateInviteToken`, `hashInviteToken`).
- `application/services/list-placement.service.ts` — `ListPlacementService`,
  used by exactly **one** use case (`create-transaction`), mixing a pure
  predicate (`canUseRequestedList`) with I/O (loading the list via its
  repository).

### After

- `InviteTokenService` became plain functions in
  `domain/transaction-list-invite/invite-token.ts`. The test from
  `domain-driven-design.md#service-placement` applies directly: zero I/O,
  no framework import, no reason to be a class at all — `@Injectable()`
  was ceremony buying nothing, and worse, it was a domain file importing
  `@nestjs/common`, a direct violation of `architecture.md`'s "domain
  never imports a framework" rule, not just a style nit.
- `ListPlacementService` failed the Application Service bar ("reused by
  ≥2 use cases") — only one use case ever called it. Its pure part became
  `domain/transaction-list/transaction-list-placement.policy.ts`
  (`canUseRequestedList`); its I/O part was inlined as a private method
  on `CreateTransactionUseCase` directly. `application/services/` is now
  empty and was deleted.
- Test coverage didn't shrink: the old service's specs split into a
  dedicated policy spec (pure predicate, no repository needed — faster
  and more honest about what's being tested) plus two use-case-level
  tests covering the same scenarios through the use case's public
  behavior, per `testing.md`'s "through behavior, not internals" rule.

### Lesson

A `.service.ts` file and `@Injectable()` are not proof of correct
placement — they're exactly the kind of pattern-by-name Hard Rule 0 warns
against. The question is never "does it look like a service", it's "does
`presentation/` call it as the entry point" (then it's a use case), "does
it have zero I/O" (then it's domain, possibly not even a class), or "do
≥2 use cases actually share this orchestration" (then, and only then,
it's an Application Service). All three existing `.service.ts` files in
this repo before this fix (`billing/application/services/subscription-lifecycle.service.ts`,
`auth/application/services/new-user-onboarding.service.ts`) were checked
against the same test and both held up — multiple real consumers,
genuine I/O/orchestration. The failure here wasn't using the pattern,
it was never checking it against a concrete test.

## Worked example: folder organization (billing vs. category)

Two real outcomes from applying `architecture.md#folder-organization`,
side by side, because the "stay flat" outcome is just as much the rule
working correctly as the "split" outcome is.

- `billing/domain/` split into `billing-provider/`, `subscription/`,
  `billing-payment/`, `billing-event/` — 4 sub-concepts, each with ≥2 files
  (an entity + its repository port), each importing little from the
  others. `billing.types.ts` stayed flat at `domain/` root because all 4
  sub-concepts import it — moving it into any one of them would have been
  arbitrary, the same reasoning `auth.errors.ts` already established.
- `category/domain/` has `category.ts` + `category.repository.ts` — one
  cohesive concept, no second sub-concept waiting to happen. It stayed
  flat. When this module was re-checked against the same criteria later,
  the answer was still "no change" — confirming the criteria are stable,
  not a one-time judgment call that erodes on a second look.

The lesson: the same rule produces opposite, equally correct outcomes
depending on actual shape. Don't let "the skill now talks about folders"
turn into splitting everything — a module failing to find a second
sub-concept is the rule succeeding, not an incomplete refactor.

## Worked example: test file organization (apps/api/src/modules/billing/application/rules)

Before `testing.md#test-file-organization` existed, `application/rules/`
held 3 pure-function files (`refund.rules.ts`, `subscription-access.rules.ts`,
`subscription-lifecycle.rules.ts`), each with its own `.spec.ts` sitting
right next to it — 6 files interleaved, source and test alternating.
Applying the new rule moved all 3 specs into a sibling
`application/rules/__tests__/`, one file per source file, same base name,
and bumped each spec's relative imports by one `../` level. The source
folder is now 3 files, easy to scan; the test folder mirrors it 1:1.
`infrastructure/mercadopago/` had the identical shape and got the same
fix. Folders with only 1-2 files (every `application/use-cases/*/`
folder in this repo) were left colocated — the rule's threshold is ≥3,
not "more than one."
