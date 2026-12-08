# Pragmatic DDD

None of these are mandatory. Each earns its place only when its "use when" column is true for the actual problem.

| Concept | Is | Use when | Skip when |
|---|---|---|---|
| Entity | Identity that persists across attribute changes | The object has behavior or invariants of its own and "which one" matters | It is a bag of fields mapped from a row — that is a row model |
| Value Object | No identity, equality by value, immutable | A concept is fully defined by its value and has its own validation (`Email`, `Money`) | A primitive already says enough and the wrapper adds no invariant |
| Aggregate | Cluster with one root guarding cross-object invariants | Several objects must change together to stay valid | Objects change independently; do not force unrelated rows into one aggregate |
| Policy / Domain Service | Stateless pure rule spanning entities | A rule spans entities and needs no I/O | It fits on one entity, or needs I/O — that is application code |
| Use Case | One business operation: load, decide, persist, return | Every operation invoked from presentation | — default home for "what happens when X" |
| Application Service | Orchestration with I/O reused by ≥2 use cases | Two or more use cases share the same multi-step orchestration | One caller — inline it into that use case |
| Repository | Port in domain + adapter in infrastructure | Persisting something with identity or invariants | Read-only report/list queries can be a plain query port |
| Bounded Context | Boundary where a term has one meaning | The same word means different things in two areas | Do not invent contexts preemptively |
| Domain Event | A fact broadcast to decoupled listeners | Several current or planned listeners, or the reaction must not block | One known listener — call it directly |

## Service placement

| It is | Lives in | Test |
|---|---|---|
| Pure rule | `domain/<concept>/<rule>.policy.ts` as plain functions | Zero I/O, zero framework imports; no class, no DI decorator |
| Use case | `application/use-cases/<verb>-<entity>/` | Presentation calls it as the entry point, even if it is short |
| Application service | `application/services/` | ≥2 use cases share its orchestration; never called from presentation |
| Infrastructure service | `infrastructure/` | Implements a port against real technology |

A `.service.ts` filename or a DI decorator is not proof of correct placement. Ask: is it an entry point (use case), does it have zero I/O (domain function), or do ≥2 use cases share it (application service)? When a one-caller service mixes a pure predicate with I/O, move the predicate to a domain policy and inline the I/O as a private method of the use case; split its tests into a policy spec plus use-case specs.

## Use case shape

- One class, one public `execute(input)`; input is a named `<Verb><Entity>Input` type carrying the acting user id.
- Dependencies injected through the constructor, named `<entity>Repository` or after the port's capability.
- Body reads top-down: validate → load → decide → write → side effects → return.
- Throw typed domain errors for business failures; return the entity or a named output (`{ note, created }`).
- Keep trivial use cases (a list that only calls the repository) for consistency: presentation always calls a use case.

## One entity per table? No

A table is a storage decision; an entity models an invariant. Lookup tables, join tables, and audit logs usually need no domain entity.

## Entities vs persistence

- Domain model: framework-free type in `domain/`; behavior and invariants live in policies, use cases, or entity methods.
- Row model: whatever the ORM returns; never leaves `infrastructure/`.
- Mappers are plain typed functions inside the adapter: `toDomain(row)`, and `toPersistence` / `toPersistenceChanges` only when shapes differ (JSON null sentinel, enum casing). No generic `Mapper<E, R>` class or builder.
- Lists are `rows.map(toDomain)`; no `*List` helpers.
- Validate JSON columns while mapping with a schema that falls back on corrupt data (`.catch(null)`), never with a type assertion.
- Response DTOs are a separate mapper in presentation (`api-contract-design.md#dtos`).
