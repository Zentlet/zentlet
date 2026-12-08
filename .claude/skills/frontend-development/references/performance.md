# Performance

Apply in priority order. Measure before micro-optimizing (sections 6–8): check it is slow, profile, find the bottleneck, apply a targeted fix.

| # | Category | Impact |
|---|----------|--------|
| 1 | Eliminating waterfalls | Critical |
| 2 | Bundle size | Critical |
| 3 | Server-side work | High |
| 4 | Client data fetching | Medium-high |
| 5 | Re-renders | Medium |
| 6 | Rendering | Medium |
| 7 | JavaScript hot paths | Low-medium |
| 8 | Advanced patterns | Low |

## 1. Eliminating waterfalls

- **Defer await until needed.** Move `await` into the branch that uses it; check cheap conditions (resource exists) before expensive fetches (permissions).
- **Parallelize independent work.** `const [user, posts] = await Promise.all([fetchUser(), fetchPosts()])`, never three sequential awaits.
- **Partial dependencies.** Start each task as soon as its own inputs resolve: `const userP = fetchUser(); const profileP = userP.then(u => fetchProfile(u.id)); const [user, config, profile] = await Promise.all([userP, fetchConfig(), profileP])`.
- **Request handlers and server mutations.** Start promises immediately (`const sessionP = auth(); const configP = fetchConfig()`), await late.
- **Streaming boundaries.** Do not await data at the page top. Move the fetch into the component that needs it and wrap it in an async boundary with a skeleton fallback so the shell paints first. To feed several components from one request, start the promise once and pass it down; each component unwraps it.
  - Skip when the data decides layout, is SEO-critical above the fold, is a small fast query, or the layout shift is unacceptable.

## 2. Bundle size

- **No barrel imports.** Import from the source module (`icons/check`, `components/Button`), or enable the bundler's package-import optimization. Icon and component libraries can pull thousands of modules (200–800 ms per cold start). Applies to icon sets, component kits, utility libraries, date libraries, observable-stream libraries.
- **Dynamic import heavy components** (code editors, charts, maps, rich text) not needed for first paint, client-only.
- **Conditional module loading.** Import large data/modules only when the feature activates; guard with a browser check so it is not bundled for the server.
- **Defer non-critical third parties** (analytics, logging, error tracking) until after the app is interactive.
- **Preload on intent.** Trigger the dynamic import on hover/focus of the opening control, or when a feature flag turns on.
- Rely on route-based code splitting; inspect output with a bundle analyzer.
- **Images.** Responsive sizes, explicit dimensions or placeholder (no layout shift), high priority above the fold, lazy below; use the framework's optimized image component when it exists.

## 3. Server-side work

- **Parallel fetching by composition.** Sibling async components fetch concurrently; a parent that awaits before rendering children serializes them. Pass slow children as `children` to a parent that fetches its own data.
- **Minimal serialization.** Pass only fields the client uses across the server→client boundary.
- **Per-request dedupe** for auth/current-user/database lookups called from many components.
- **Cross-request LRU cache** with TTL (e.g. `max: 1000, ttl: 5 min`) for data hit by sequential user actions; isolated instances need a shared cache store.
- **Non-blocking side work.** Run logging, analytics, notifications, cache invalidation, cleanup after the response is sent.

## 4. Client data fetching

- Shared server data goes through the query cache (dedupe, cache, revalidate), never fetch-in-effect + local state per instance.
- Immutable data uses a never-revalidate query; mutations go through the cache's mutation API.
- Deduplicate global event listeners: N hook instances → one window listener dispatching from a module-level `Map<key, Set<callback>>`.

## 5. Re-renders

- Read dynamic state (URL params, storage) on demand inside the handler when it is not rendered.
- Extract expensive subtrees into memoized components so the parent can early-return (loading) before computing them. Skip if an auto-memoizing compiler is enabled.
- Effect dependencies are primitives (`user.id`); derive booleans before the effect.
- Subscribe to derived booleans (media query) instead of continuous values (width).
- Functional state updates for stable callbacks and no stale closures.
- Lazy state initializers for expensive initial values.
- Mark frequent non-urgent updates (scroll, typing-driven filtering) as transitions.

## 6. Rendering

- **Animate a wrapper element, not the SVG**, for GPU-accelerated `transform`/`opacity`.
- **Long lists:** `content-visibility: auto; contain-intrinsic-size: 0 80px;` per item (skips layout/paint off-screen, ~10× faster initial render for 1000 items); virtualize very large lists.
- **Hoist static markup** (skeletons, large static SVG) to module constants. Skip if the compiler hoists automatically.
- **SVG precision:** 1 decimal place in path data; automate with an SVG optimizer (`--precision=1 --multipass`).
- **Client-stored preferences without flicker:** never read browser storage during server render (crashes) or in an effect after hydration (flash of default). Inject a small synchronous inline script that reads storage and sets the DOM (class/attribute) before hydration. Use for theme, preferences, auth hints.
- **Keep toggled expensive subtrees alive** (hidden mode / offscreen component when the framework offers one) to preserve state and DOM instead of remounting.
- **Explicit conditionals:** ternary or real boolean, never `number && <X/>`.

## 7. JavaScript hot paths

- Batch style changes through a class toggle or `cssText`, not property by property (one reflow).
- Build a `Map` once for repeated lookups by key instead of `.find()` in a loop (1M → 2K ops for 1000×1000).
- Cache deep property access and `array.length` outside loops.
- Cache repeated pure function results in a module-level `Map` (e.g. slugify per name); module-level, not a hook, so utilities can use it.
- Cache `localStorage`/`sessionStorage`/cookie reads in memory; update the cache on write; invalidate on the `storage` event and when the tab becomes visible.
- Combine multiple `.filter()`/`.map()` passes into one loop.
- Compare array lengths before expensive comparisons (sort, deep equal, serialize).
- Return early once the result is known.
- Hoist `RegExp` to module scope or memoize it; escape user input; beware global (`/g`) regex `lastIndex` state.
- Min/max with a single loop, not a sort (O(n) vs O(n log n)); `Math.min(...arr)` only for small arrays.
- `Set`/`Map` for repeated membership checks instead of `array.includes`.
- Immutable array methods (`toSorted`, `toReversed`, `toSpliced`, `with`) instead of mutating props/state; fallback `[...arr].sort()`.

## 8. Advanced

- Store event handlers in refs (or the effect-event primitive) when an effect must not resubscribe on handler identity changes.
- Latest-value ref for callbacks used inside timers/effects without listing them as dependencies.
