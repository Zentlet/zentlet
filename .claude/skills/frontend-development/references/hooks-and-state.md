# Hooks and State

## Hook rules

- Call hooks at the top level only, same order every render; names start with `use`.
- Clean up every subscription, timer, and listener an effect creates.
- One view hook per container: takes an options object (`{ order, onSaved }`), returns state plus intent-named handlers (`changeNote`, `toggleGiftWrap`, `save`, `remove`).
- Hooks orchestrate; decisions live in `lib/` (`planOrderSave(existing, input, today)`), so they are testable without rendering.
- Side effects that belong to the interaction (analytics tracking, toasts) fire from the hook handler, not from components.
- Multi-step interactions are explicit state (`isConfirmingRemove`: first press arms, second press deletes).

## When to extract a hook

| Pattern | Extract when |
|---------|-------------|
| Storage-backed value | Same storage logic needed twice |
| Debounce/throttle | Multiple debounced values |
| Data fetching | Repeated fetch pattern (prefer the query cache) |
| Form | Complex form state |
| Generic UI behaviour (scroll lock, outside click, long press) | Used by 2+ features → `core/hooks` |

## State selection

| Complexity | Solution |
|------------|----------|
| Simple local | Local state or reducer |
| Shared in a subtree | Context |
| Server data | Query-cache library (stores layer) |
| Complex global client state | Small global store |

| Scope | Where |
|-------|-------|
| One component | Local state |
| Parent and child | Lift state up |
| Subtree | Context |
| App-wide | Global store |

## State correctness

- Derive values during render instead of syncing them with effects.
- Reset or adjust state when a prop changes by comparing with the previous value during render (`if (order !== opened) { setOpened(order); ... }`), not in an effect.
- Updates that depend on current state use the functional form: `setItems(curr => [...curr, ...newItems])`. Prevents stale closures and keeps callbacks stable. Direct set is fine for static values or values from arguments.
- Expensive initial values use a lazy initializer (pass `() => buildSearchIndex(items)`, not `buildSearchIndex(items)`), so it runs once instead of every render. Applies to storage reads, index/map building, DOM reads, heavy transforms. Skip for cheap literals.
- Never mutate props or state: use `toSorted`, `toReversed`, `toSpliced`, `with`, or spread copies.

## Effects

- Depend on primitives, not objects: `[user.id]`, not `[user]`.
- Derive the boolean before the effect: `const isMobile = width < 768` then depend on `isMobile`.
- Subscribe to derived state (a media-query boolean) instead of continuous values (window width).
- Do not subscribe to dynamic state (URL params, storage) that is only read inside a callback; read it on demand in the handler.
- Keep effects stable when a callback prop changes: store the latest handler in a mutable ref updated after each render (`useLatest(onSearch)` → call `onSearchRef.current(query)` inside the effect) or use the framework's effect-event primitive. The effect then depends only on real triggers (`[query]`), never on the callback.

- Frequent non-urgent updates (scroll position, filtering large lists) are marked low priority with the framework's transition API.
- Global listeners shared by many hook instances register once in a module-level registry (`Map<key, Set<callback>>`) with a single window listener.

## Forms

- Schema-first: define the schema in `schemas/`, infer the form values type from it, export shared limits (`DESCRIPTION_MAX_LENGTH`) from the schema module.
- A form hook owns the form instance with a schema resolver; components only bind fields.
- Validation messages are user-facing and translatable.
- API payload schemas reuse `lib/` rules inside refinements so client and server validate identically.
- Use the framework's form-action state and optimistic-update primitives when present.

## Memoization

- Profile before optimizing; if an automatic memoizing compiler is enabled, skip manual memoization.
- Otherwise memoize expensive computations and stable callbacks passed to memoized children; extract expensive subtrees into memoized components so the parent can return early (loading) before computing them.
