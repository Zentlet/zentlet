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
