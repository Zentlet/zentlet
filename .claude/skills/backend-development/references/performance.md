# Performance and scalability

Apply this gate when a change queries a table that grows with usage, or returns a list to a client. Small bounded tables and one-off admin jobs do not need it.

## N+1 queries

Never call the repository once per item of a previous result. Fetch related records in one query (`include`/join, `where id in (...)`). A repository call inside a loop over query results is always worth a second look.

## Projection

Select only what the caller reads. A method that needs one column selects one column; a method that needs a relation includes it. No default "include everything in case".

## Pagination

Every list endpoint returns a bounded page; cursor + limit by default (`api-contract-design.md#pagination`).

## Indexing

Every new `where` or `orderBy` on a growing table needs a matching index. Check the schema and add it in the same generated migration.

## Caching

Cache only values read far more often than they change, on hot paths. Every cache needs an invalidation path (write-through or TTL). Never cache authorization-gated data at a layer that skips the authorization check on the next read. The cache is optional infrastructure: the app works without it.

## Connections and clients

Reuse the injected, pooled DB client and shared HTTP/cache clients. Flag any code creating a client or connection per request.

## Work off the request path

Move slow, non-critical work (notifications, recalculations) to the background runner (`data-integrity.md#background-work`) instead of making the client wait.
