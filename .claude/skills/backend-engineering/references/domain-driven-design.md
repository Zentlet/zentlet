# Pragmatic DDD

None of these are mandatory. Each earns its place only when the "use when"
column is true for the actual problem — otherwise skip it.

| Concept | Is | Use when | Skip when |
|---|---|---|---|
| **Entity** | Has identity that persists across changes to its attributes | The object has behavior/invariants of its own, and "which one" matters (two entities with identical fields are still different) | It's just a bag of fields a repository maps from a row — that's an infra row model, not a domain entity |
| **Value Object** | No identity; equality by value; often immutable | A concept is defined entirely by its value and has its own validation (e.g. an `Email`, a `Money`) | A primitive already says enough and adding a wrapper buys no new invariant |
| **Aggregate** | A cluster of entities/VOs with one root that enforces invariants across the whole cluster | Multiple objects must change together to stay valid, and something must guard that | Objects change independently and nothing enforces a cross-object rule — don't force unrelated rows into one aggregate |
| **Domain Service** | Stateless domain logic that doesn't belong to one entity | A rule genuinely spans multiple entities/aggregates and isn't orchestration (no I/O) | The logic fits naturally on one entity, or it needs a repository/HTTP call — that's an Application Service |
| **Application Service / Use Case** | Orchestrates: loads via repository, calls domain, calls ports, persists | Any operation that needs I/O or coordinates multiple domain objects/ports | — this is the default home for "what happens when X happens"; this repo's `application/use-cases/*` |
| **Repository** | Port (interface in domain) + adapter (implementation in infrastructure) for loading/persisting an aggregate | Persistence of something with identity/invariants that the domain needs loaded as a whole | Simple reads for a UI list/report — a direct query in infrastructure is fine, it doesn't need a repository abstraction |
| **Bounded Context** | A boundary where a term has one specific meaning | The same word means different things in two parts of the system (e.g. "account" in billing vs in auth) | Don't invent contexts preemptively — most small/medium apps have very few real ones |
| **Domain Event** | A fact that happened, broadcast to decoupled listeners | Multiple current or clearly-planned listeners, or the reaction must not block the triggering use case | One known listener today — call it directly; add the event when a second listener actually shows up |

## One entity per table? No.

A database table is a storage decision. A domain entity models an
invariant someone has to protect. Model the **aggregate that enforces a
rule**, not the schema. A lookup table, a join table, or a table that's
pure history/audit log usually needs no domain entity at all — just an
infra row model behind a repository or a plain query.

## Entities vs persistence

- **Domain model** (Entity/Aggregate, lives in `domain/`): has behavior and
  enforces its own invariants in its constructor/methods. Framework-free.
- **Infrastructure row model**: whatever Prisma/the ORM returns — a plain
  shape with no business methods. The repository adapter maps row ↔ domain
  model at the boundary; the row shape never leaks past `infrastructure/`.

If a "domain" object has no behavior and no invariant beyond "these fields
exist", it's a row model wearing a domain costume — put it in
`infrastructure/` and stop pretending otherwise.
