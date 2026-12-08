# Feature Workflow

## 0. Understand

- Restate the outcome, inputs, outputs, and edge cases. Ask one question if a product decision is open.
- Read one existing feature end to end (types → service → store → hook → ui → tests) and copy its shape.
- List what is reused: core primitives, `lib/` helpers, existing services.

## 1. Contracts

- `types/index.ts`: transport types and unions (`type OrderStatus = "draft" | "placed" | "cancelled"`).
- `schemas/`: form schema (user-facing messages, exported limits) and API payload schema (refinements call `lib/` rules).
- Agree the endpoint shape with the backend before writing the service.

## 2. Pure logic (test-first)

- Put every rule, calculation, parser, and save planner in `lib/` with injected `today`/ids.
- Write `__tests__` for each rule and edge case; run them RED, implement GREEN, refactor.

## 3. Service

- Add methods to `services/<feature>.service.ts` extending the API base client; export payload types; return `response.data`.

## 4. Store

- Key factory and mutation keys; query using the service; mutation defaults with optimistic update, rollback, error reporting, invalidation when the queue drains.
- Store hook exposes intent functions that call the `lib/` planner.
- Test with a real query client and a mocked service.

## 5. View hook

- `hooks/useXView.ts`: options in, state + intent handlers out; analytics and confirmations here.
- Test with the render-hook utility.

## 6. UI

- Container component calls the hook; presentational children get primitives and callbacks.
- Reuse core primitives; translate every string; handle loading, empty, error, success.
- Client-only where interactive; heavy parts dynamically imported.

## 7. Route

- Thin page composing the feature; loading and error views for the segment; metadata if public.

## 8. Performance pass

Walk `performance.md` sections 1–6 for the new code: no waterfalls, no barrel imports, minimal props across the server→client boundary, query cache instead of fetch-in-effect, stable effect dependencies.

## 9. Verify and close

- Lint, typecheck, unit, integration (if server touched), end-to-end for the flow; report observed results.
- Check layer direction of every new import.
- No comments, no dead code, no unused exports.
- Summarize files per layer, tests, and deviations.
