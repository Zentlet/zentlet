# Testing

## Pyramid

| Level | Target | Tooling |
|-------|--------|---------|
| Unit | `lib/` pure functions, `schemas/` | Test runner, node environment |
| Unit with cache | `stores/` (mutations, optimistic updates, error mapping) | Real query client, mocked service module |
| Hook | `hooks/` view hooks | Render-hook utility in a DOM environment |
| Integration | Server endpoints against a real test database | Separate config and database, excluded from the default run |
| End-to-end | Critical user flows in a browser | Browser runner with auth setup and fixtures |

Most coverage lives in `lib/` and hooks. Components stay thin, so they are covered by hook tests plus end-to-end flows; avoid snapshot tests of markup.

## Rules

- Tests live in a sibling `__tests__/` folder of the layer they cover; test helpers too. Never loose beside source files.
- Test behavior through the public interface: function results, hook return values, cache contents, visible UI.
- One test per rule; name it in the product's language describing behavior ("without a previous order, creates one dated today").
- Assert every observable effect: return value, cache state, reported errors, calls to the service.
- Deterministic: inject `today`/ids; fixed fixtures as named constants (`placedOrder`); no real network.
- Cover the cases the rule names, plus edge cases, error states, and accessibility of critical controls.
- Write the failing test first when the expected outcome is clear (RED → GREEN → refactor).
- Before refactoring complex logic (parsers), add characterization/snapshot tests of current outputs.
- For a bug, reproduce it in a test first.

## Per layer

### `lib/`

```ts
describe("planOrderSave", () => {
  it("same items, new note: only updates the note", () => {
    const plan = planOrderSave(placedOrder, { total: 80, note: "gift" }, TODAY)
    expect(plan).toEqual({ update: { orderId: "o1", note: "gift" } })
  })
})
```

### `stores/`

- Mock the service module so each method (`xService.getX`, `xService.createX`) is a mock function.
- Use a real query client; register mutation defaults; drive mutations through an observer.
- Assert optimistic cache content, rollback on error, status mapping (409, 404), and error reporting.
- Build HTTP errors with the client's real error type and status.

### `hooks/`

- DOM environment; render with initial props; act on returned handlers; await async results.
- Mock only external boundaries (AI actions, services); keep `lib/` real.
- Cover: initial state from props, each handler, prop changes, guarded no-ops.

### Integration and end-to-end

- Integration suites use their own database and config; they do not run in the default unit command. Never claim integration coverage unless that command ran.
- End-to-end specs cover sign-in, the main create/edit/delete flow of each feature, and destructive actions.

## Commands to run before finishing

Lint → typecheck → unit tests → integration tests (if server code changed) → end-to-end for the touched flow. Report each with its observed result.
