# Design patterns — judgment, not reflex

Hard Rule 0 applies here more than anywhere else: a pattern's name is never
the justification. Before reaching for any row below, name the concrete
problem in **this** code that the pattern removes. If you can't, the
simplest procedural code (a function, an `if`, a plain object) is the
correct design — not a weaker failure to use a pattern.

Most of these already exist in this repo under a different name (hexagonal
ports, the DI container, use cases). Where that's true, the table points
there instead of describing a second, competing version.

| Pattern | Concrete problem it solves | SOLID it serves | Reflex misuse to avoid | In this repo |
|---|---|---|---|---|
| **Strategy** | The *same* operation must vary by a type/condition that will gain more cases over time (e.g. 3+ payment providers, 3+ notification channels) | OCP (add a case without editing the switch), DIP | Wrapping a single `if/else` with two branches — that's just a conditional, not variation that will grow | `architecture.md#duplication` step 2/3 covers when composition/inheritance earns its keep; prefer an injected strategy object over a `switch` only once a 3rd case is a near-certain next step |
| **Template Method** | One algorithm, exactly one point of variation, a 3rd subclass is a near-certain next step | OCP, LSP | Using it for a single pair of subclasses with no 3rd on the horizon | `BaseRateLimitGuard` — see `architecture.md#duplication`, don't cite it as a default, it was the one judgment call that earned it |
| **Factory Method / Simple Factory** | Construction logic itself has branching (which concrete class to build depends on input), and that branching would otherwise be duplicated at every call site | SRP, OCP | Wrapping a single `new X()` in a function called "factory" — that's not hiding any decision | NestJS custom providers (`useFactory`) already give you this for DI-managed construction — `nestjs.md` |
| **Builder** | An object has many optional/combinable construction parameters and plain constructor args would be an unreadable positional pile | SRP | Building one for an object with 2-3 fields — an options object literal is enough | — not currently needed; zod schemas already validate shaped input before it reaches a constructor |
| **Adapter** | External tech's interface doesn't match the shape the domain needs, and the domain must not know about that tech | DIP, ISP | Adding an interface for a dependency with exactly one implementation and no second one planned | This **is** the repo's domain port + infrastructure adapter convention — `architecture.md#dependencies`. Don't name a second "Adapter pattern" on top of it |
| **Decorator (structural, not `@Decorator()`)** | Behavior must be added around an existing object (caching, logging, retry) without changing its class, and combinations of these wrappers are plausible | SRP, OCP | Reaching for a class-wrapping Decorator when NestJS interceptors already do this at the framework layer | NestJS Interceptors are this pattern applied to the request lifecycle — `nestjs.md#request-lifecycle`. Don't hand-roll a second wrapping mechanism next to them |
| **Facade** | Several fine-grained ports/services must be called together, in the same order, by more than one entry point | SRP | Wrapping a single service call in a same-shaped "facade" that adds a name but removes nothing | An Application Service reused by ≥2 use cases is this repo's Facade — `domain-driven-design.md#service-placement` (`subscription-lifecycle.service.ts`). One caller only → inline it, don't pre-build the facade |
| **Observer / Domain Event** | A fact that happened has, or will clearly soon have, multiple independent listeners, or the reaction must not block the triggering use case | OCP, SRP | Introducing an event bus for one known listener "in case another shows up" | `domain-driven-design.md` Domain Event row — same YAGNI test applies |
| **Command** | An operation needs to be represented as an object (undo, queueing, logging the intent, replaying) rather than just called | SRP | Calling it a "Command pattern" when it's just a method call — most use cases don't need this | Every `application/use-cases/*` entry point already *is* the Command pattern (one class, one `execute`, one business operation) — don't layer a second Command abstraction on top of a use case |
| **Chain of Responsibility** | Several independent checks must run in a fixed order, each able to stop the chain, and the set of checks will grow | OCP, SRP | Building a custom chain when the framework's own pipeline already is one | NestJS's Middleware → Guard → Interceptor → Pipe pipeline is this pattern — `nestjs.md#request-lifecycle`. A new cross-cutting check is a new Guard/Interceptor, not a new chain mechanism |
| **Specification** | A business rule ("is this subscription eligible for refund") is reused in more than one place (a query filter AND a validation check) and is complex enough that duplicating the boolean logic risks drift | SRP, OCP | Wrapping a single `if` used in exactly one place — that's not reuse, it's indirection | Not currently present; if a domain predicate starts getting copy-pasted across a use case and a query, this is the escalation — not a bigger `if` |
| **Singleton** | — | — | Hand-rolling one (module-level mutable state, a static instance) is almost always wrong here | NestJS's DI container already makes every provider a singleton by default (`providers`-scoped). Never build a second one manually — inject it instead |

## How to use this table while implementing

1. Hit a point where behavior must branch, vary, or compose → check this
   table for the *name* of what you're about to build.
2. Check the "concrete problem" column against what you actually have. If
   it doesn't match (no real growth expected, one caller, one
   implementation), don't apply the pattern — write the direct, boring
   version.
3. Check "In this repo" first — most of these already have a home
   (ports/adapters, use cases, Application Services, NestJS's own
   pipeline). Extending an existing one beats introducing a parallel
   mechanism with a different name for the same idea.
4. State which pattern you applied and why in the Output Contract, same as
   any other Hard Rule/Decision Gate — "Strategy, because a 3rd payment
   provider is already scheduled" is a justification; "Strategy pattern"
   alone is not.
