# Design patterns — judgment, not reflex

A pattern's name is never the justification. Name the concrete problem in this code that the pattern removes; if you cannot, the direct version (a function, an `if`, a plain object) is the correct design.

Most patterns already exist in a hexagonal codebase under another name. Extend the existing mechanism instead of adding a parallel one.

| Pattern | Concrete problem it solves | SOLID | Reflex misuse | Usually already present as |
|---|---|---|---|---|
| Strategy | One operation varies by a type that will gain more cases (3+ providers, 3+ channels) | OCP, DIP | Wrapping a two-branch `if` | A port with several adapters selected at wiring |
| Template Method | One algorithm, one variation point, a 3rd variant near-certain | OCP, LSP | One pair of subclasses with no 3rd in sight | An abstract base guard or adapter |
| Factory | Construction branches on input and the branching would repeat at call sites | SRP, OCP | Wrapping a single `new X()` | DI factory providers |
| Builder | Many optional, combinable construction parameters | SRP | Objects with 2–3 fields; use an options object | Request schemas already shape input |
| Adapter | External tech's interface differs from what the domain needs | DIP, ISP | An interface with one implementation and no plan for a second | Domain port + infrastructure adapter |
| Decorator (structural) | Add caching, logging, retry around an object without changing it | SRP, OCP | Hand-rolled wrappers beside framework interceptors | Interceptors / middleware |
| Facade | Several ports must be called together, in order, by >1 entry point | SRP | Same-shaped wrapper over one call | Application service shared by ≥2 use cases |
| Observer / Domain Event | A fact with several independent listeners, or reactions that must not block | OCP, SRP | An event bus for one listener | Direct port call until a 2nd listener appears |
| Command | An operation must be an object (queue, replay, undo, audit) | SRP | Naming a method call "command" | Each use case already is one command |
| Chain of Responsibility | Ordered independent checks, each able to stop, set will grow | OCP, SRP | A custom chain next to the framework pipeline | Middleware → guard → pipe pipeline |
| Specification | A rule reused as both query filter and validation, complex enough to drift | SRP, OCP | Wrapping one `if` used once | Domain policy functions |
| Singleton | — | — | Module-level mutable state or static instances | DI container scope |

## Applying

1. When behavior must branch, vary, or wrap, look up the name of what you are about to build.
2. Check the concrete-problem column against reality: growth expected, several callers, several implementations. If not, write the boring version.
3. Check the last column: extend the existing home before introducing a new mechanism.
4. Justify in the output: "Strategy, because a third provider is already scheduled" — never just "Strategy pattern".
