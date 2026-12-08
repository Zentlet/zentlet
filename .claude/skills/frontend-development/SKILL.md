---
name: frontend-development
description: "Trigger: frontend feature, UI component, hook, client service, data fetching, UI architecture, UI performance, frontend tests. Build layered, tested UI."
license: Apache-2.0
metadata:
  author: "cesarcunyarache"
  version: "1.0"
---

## Activation Contract

Load when creating, reviewing, or refactoring frontend code: feature folders, components, hooks, client services, server-state caches, forms and schemas, rendering/data-fetching strategy, bundle or render performance, frontend tests.

## Hard Rules

- Follow the project's existing patterns first; these rules fill gaps, never override local conventions.
- Organize by feature (screaming architecture): `features/<feature>/{ui,hooks,lib,services,stores,schemas,types}`; app-wide shared code in `core/`, generic helpers in `lib/`.
- Dependencies flow one way: route → ui → hooks → stores → services → core; `lib` and `types` import nothing above them; no feature cycles.
- Components render; hooks decide; `lib` computes (pure, no I/O); services only talk HTTP.
- Render on the server by default; ship client code only for interactivity.
- No sequential awaits for independent work; no barrel imports; no fetch-in-effect for shared server data.
- Clarity over brevity: business names, guard clauses, named result unions, no comments in feature code.
- Every behavior change ships with a test in a sibling `__tests__/`; refactors never change behavior.

## Decision Gates

| Need | Put it in |
|------|-----------|
| Markup, layout, copy | `ui/` component |
| State, handlers, orchestration for one view | `hooks/useX.ts` |
| Rule, calculation, parsing, planning | `lib/` pure function |
| HTTP call | `services/x.service.ts` |
| Cached server data, mutations, optimistic updates | `stores/x.store.ts` |
| Input validation | `schemas/` |
| Used by 2+ features | `core/` (UI, hooks, services) or `lib/` (helpers) |

| Rendering question | Choice |
|--------------------|--------|
| Needs events, local state, browser APIs | Client component, as low in the tree as possible |
| Only reads data | Server-rendered component |
| Both | Server parent passes minimal props to a client child |

## Execution Steps

1. Read neighbours: an existing feature, its service, store, hook, and tests.
2. Define `types/` and `schemas/`; write `lib/` rules test-first.
3. Add the service method, then the store (keys, query, mutations).
4. Write the view hook returning state plus intent-named handlers; test it.
5. Write presentational components fed only by props and callbacks.
6. Compose in the route; add loading, error, and empty states.
7. Apply `references/performance.md`; run lint, typecheck, unit tests, then browser tests for the flow.

## Output Contract

Return: files created or changed per layer, tests added and their results, performance rules applied, and any deviation from these rules with its reason.

## References

- `references/architecture.md` — feature layout, layers, dependency direction
- `references/components.md` — container/presentational, atomic design, composition
- `references/hooks-and-state.md` — hooks, state placement, effects, forms
- `references/services-and-data.md` — API client, services, caching, server vs client work
- `references/performance.md` — waterfalls, bundles, re-renders, rendering, JS hot paths
- `references/clean-code.md` — naming, functions, readability, editing discipline
- `references/testing.md` — what to test per layer and how
- `references/feature-workflow.md` — end-to-end checklist for a new feature
- `assets/feature-templates.md` — service, store, hook, component, test skeletons
