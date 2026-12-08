# Services and Data

## API base client (`core/services/api.service.ts`)

- An abstract class wrapping the HTTP client; knows nothing about domains, UI, or caching.
- Base URL from env; empty string = same origin.
- Sends credentials, sets a request timeout constant (a hanging write must not block a queue; timeout counts as a network error and is retried).
- Response interceptor handles 401 in the browser by calling a replaceable handler (`setUnauthorizedHandler(fn)` returns a restore function), default: redirect to sign-in.
- Exposes typed verbs: `get<T>(url, params)`, `post<T>`, `put<T>`, `patch<T>`, `delete<T>(url, data)`, `request<T>`.

## Errors (`core/services/api-error.ts`)

- Services let HTTP errors propagate unchanged; never wrap or swallow them.
- One translation point for UI: `getApiErrorMessage(error, fallback)` and `getApiErrorStatus(error)`.
- Map expected statuses to named outcomes in the store (409 → "already exists", 404 on delete → treat as done).

## Feature services (`features/<x>/services/x.service.ts`)

```ts
class OrderService extends APIService {
  async getOrders(): Promise<TOrder[]> {
    const response = await this.get<TOrder[]>("/api/orders")
    return response.data
  }
}
export const orderService = new OrderService()
```

- One class per resource, methods named verb + noun, return `response.data` typed.
- Payload types (`CreateOrderPayload`) exported next to the service.
- No caching, no UI feedback, no business decisions in services.

## Server-state stores (`features/<x>/stores/x.store.ts`)

- Key factories: `xKeys = { all, lists, list(filters), detail(id), summary(filters) }`; mutation keys `xMutationKeys = { all, create, update, remove }`.
- Register mutation defaults centrally (`registerXMutations(queryClient)`) so paused/offline mutations can resume after reload.
- Optimistic flow per mutation: `onMutate` cancels queries and writes the cache; `onError` rolls back or refetches and reports; `onSettled` invalidates when the mutation queue drains.
- Client-generated UUIDs for created entities make retries idempotent.
- The store hook exposes intent-named functions (`saveOrder`, `deleteOrder`), never raw mutation objects; it delegates the decision to a pure planner in `lib/`.
- Use the query cache for shared server data instead of fetch-in-effect plus local state: it deduplicates requests, caches, and revalidates. Immutable data (config) never revalidates.

## Server vs client work

| Need | Where |
|------|-------|
| Database or secret-backed data | Server-rendered component or server endpoint |
| External API | Server fetch with explicit caching policy |
| User input | Client state + server mutation (endpoint or server action) |
| Interactive cached data | Client query cache via service |

### Fetch caching policy

| Data | Policy |
|------|--------|
| Rarely changes | Static, cached at build |
| Changes periodically | Time-based revalidation |
| Per request/user | No store (dynamic) |
| Changed by a mutation | On-demand invalidation by path or tag |

### Server mutations and endpoints

- Validate every input with a schema; return typed responses and correct status codes; handle errors explicitly.
- Correct verbs: GET read, POST create, PUT/PATCH update, DELETE remove.
- Trigger cache invalidation after mutating.
- Start independent promises early, await late; schedule logging, analytics, notifications after the response is sent (post-response hook behind an interface).

### Server→client boundary

- Pass only the fields the client uses (`name={user.name}`, not `user={user}`); everything crossing the boundary is serialized into the page.
- Serialize persistence rows into transport types in `lib/serialize.ts` (`Date` → ISO string, decimals → number).

## Server caching

- Per-request deduplication: memoize per request functions called from many places (current user, session, permissions).
- Cross-request: an LRU cache with TTL for data hit by sequential requests within seconds; across isolated instances use a shared cache store.

## SEO metadata

- Static metadata for fixed pages; generated per route for dynamic ones.
- Title 50–60 chars, description 150–160 chars, social preview image, canonical URL.
