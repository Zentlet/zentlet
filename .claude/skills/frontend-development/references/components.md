# Components

## Types

| Type | Use | State |
|------|-----|-------|
| Server-rendered | Data reading, layout, static content | None |
| Client | Interactivity, browser APIs | Local state, effects |
| Presentational | Display | Props only |
| Container | Wires a view hook to presentational children | Delegated to the hook |

## Container–presentational via hooks

- The container component calls one view hook (`const sheet = useOrderSheet(...)`) and renders; it holds no business logic.
- Presentational children receive primitives and callbacks only (`hasOrder`, `canSave`, `onSave`, `onRemove`); they do not fetch, read stores, or track analytics.
- Forms: `onSubmit` prevents default and calls the hook's intent handler (`sheet.save()`).
- Split a component when it has two reasons to change or when a section is reusable; prefer small, focused files.

## Atomic design mapping

| Level | Location |
|-------|----------|
| Atoms, molecules (button, field, pill select, sheet, toast) | `core/components/ui/` |
| Organisms (feature sections: form, grid, detail sheet, footer) | `features/<x>/ui/` |
| Templates and pages | routes/layouts |

Size, spacing, and variants of a shared primitive live inside the primitive; callers do not override them through ad-hoc class props.

## Design rules

- One responsibility per component.
- Props down, events up; callbacks named `onX`, handlers inside named `handleX` or intent verbs.
- Composition over inheritance; accept `children` or named slot props (`footer`, `upgrade`) instead of boolean flags that switch layouts.
- Compound components (Tabs, Accordion, Dropdown): parent provides context, children consume it.
- Logic reuse: extract a hook. Render flexibility: render props or slots. Cross-cutting wrapping: higher-order component only as last resort.
- Props typed with an `interface XProps`; unions and complex shapes with `type`; generics for reusable containers.
- Booleans as questions: `isOpen`, `hasOrder`, `canSave`.
- All user-facing copy goes through the i18n translation function; no hardcoded strings.
- Hoist static config (animation variants, option lists, class strings) to module-level constants.

## Lists and conditionals

- Keys are stable unique IDs, never the array index.
- Conditional render with a ternary or a real boolean (`count > 0 ? <Badge/> : null`), never `count && <Badge/>` (renders `0`).

## States every data view handles

Loading (skeleton matching final layout), empty, error (fallback + retry, preserve user input), success.

## Error boundaries

| Scope | Placement |
|-------|-----------|
| App-wide | Root |
| Feature | Route or feature root |
| Component | Around risky third-party or heavy widgets |

Recovery: show fallback UI, log the error, offer retry, keep user data.

## Anti-patterns

| Don't | Do |
|-------|----|
| Mark everything client-side | Server by default, client leaves |
| Deep prop drilling | Composition (pass children) or context |
| Giant components | Split by responsibility |
| Effects for everything | Derive during render, fetch on the server or via the query cache |
| Logic in markup | Move to hook or `lib/` |
| Index as key | Stable ID |
