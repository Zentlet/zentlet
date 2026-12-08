# Architecture

## Screaming layout

Top-level folders name the business, not the technology.

```
src/
├── app/ or routes/        # routing only: thin pages composing features
├── features/
│   └── <feature>/
│       ├── ui/            # components only, grouped by topic when many (ui/form, ui/list, ui/detail)
│       ├── hooks/         # useX.ts (camelCase), grouped by topic when many
│       ├── lib/           # pure logic: rules, calculations, parsers, planners, serializers
│       ├── services/      # <feature>.service.ts — HTTP calls for this resource
│       ├── stores/        # server-state cache: keys, queries, mutations, useXStore()
│       ├── schemas/       # validation schemas (form input, API payloads)
│       ├── types/         # index.ts — transport and view types
│       └── <layer>/__tests__/  # tests beside the layer they cover
├── core/                  # app-wide shared code
│   ├── components/ui/     # design-system primitives (atoms, molecules)
│   ├── hooks/             # generic hooks (scroll lock, toast, confirmation)
│   ├── services/          # API base client + error helpers
│   └── <cross-cutting>/   # theme, offline queue, analytics consent
├── lib/                   # generic helpers with no feature knowledge (dates, money, site config)
└── test/                  # shared test setup, integration harness
```

Create only the layers a feature needs. Optional layers: `ai/`, `server/` (server-side domain/application/infrastructure, following backend clean-architecture rules), `providers/`.

## Layer responsibilities (hexagonal mapping)

| Layer | Role | May import |
|-------|------|-----------|
| `ui/` | Presentation (driving adapter) | hooks, stores, lib, types, core UI, other features' ui/types |
| `hooks/` | Application logic for one view or interaction | stores, lib, types, schemas, core hooks |
| `stores/` | Server-state port: cache keys, queries, mutations | services, lib, types, core services |
| `services/` | HTTP adapter for one resource | core API client, types |
| `lib/` | Domain rules, pure | types, other `lib/` |
| `schemas/` | Validation contracts | lib (for shared rules), types |
| `types/` | Shapes | nothing |

## Dependency rules

- One direction: route → ui → hooks → stores → services → core. `lib`/`types` sit at the bottom.
- `lib/`, `stores/`, `services/` never import `ui/` or `hooks/`.
- No circular imports between features. Cross-feature use goes through the other feature's `types`, store hook, or a `ui` component — never its internals.
- A helper used by two or more features moves to `lib/` (generic) or `core/` (app infrastructure). Do not duplicate it.
- Code used in one place stays in that place (colocation); no `utils` file holding one function.

## Routes

- Pages stay thin: read store hooks, hold page-level UI state only (which sheet/dialog is open, selected item), compose feature components.
- Each route segment provides its own loading state, error boundary, and not-found view.
- Shared chrome lives in layouts; group routes for organization without changing URLs.
- Modals that need a URL use the router's parallel/intercepting route mechanism when available.

## Server-side code inside the frontend app

- Treat it as a backend that will move out: no routing-framework imports in business or infrastructure modules; depend on small interfaces with adapters chosen by environment.
- Optional infrastructure (cache store, error tracking, analytics, bot protection) is env-gated; the app keeps working when it is absent or down.
- Name env vars after the technology (`REDIS_URL`), never the vendor.
- The API base URL comes from env; empty means same origin, so a separate backend is one env change.

## Naming

| Element | Convention |
|---------|-----------|
| Component files | kebab-case `order-sheet.tsx`, named export `OrderSheet` |
| Hook files | camelCase `useOrderSheet.ts` |
| Service | `<feature>.service.ts`, class `XService`, exported singleton `xService` |
| Store | `<feature>.store.ts`, hook `useXStore`, key factory `xKeys`, `xMutationKeys` |
| Schema | `<feature>.schema.ts` (form), `<feature>-api.schema.ts` (payloads) |
| Tests | `__tests__/<file>.test.ts`; integration `*.integration.test.ts`; browser specs `*.spec.ts` |
