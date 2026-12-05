# Observability

Add logging/metrics/tracing because a specific question needs answering in
production — not as default ceremony on every function.

## Structured logging

Log an object first, a short dotted event name second — never a formatted
string with values interpolated into it. `this.logger.error({ err, key:
key.split(':')[0] }, 'rate_limit.unavailable')` is the pattern already in
this repo: structured fields, a stable event name greppable across
deployments, and `key.split(':')[0]` deliberately drops the per-user tail
of the key before logging — carry that same instinct (log the shape, not
the identifying value) into new logging, per
`references/security.md#sensitive-data-in-storage`.

## Correlation IDs

Worth it once a single logical request spans multiple services/processes
and you need to stitch their logs together. A single NestJS process
handling one request top-to-bottom doesn't need one beyond what the HTTP
request ID already gives you — don't add a correlation-ID system for a
monolith that doesn't have the fan-out problem yet.

## Metrics

Default to RED (Rate, Errors, Duration) per endpoint/operation that
matters for user-facing latency or reliability — not a counter for every
internal function call. A metric with no alert or dashboard that will ever
read it isn't observability, it's noise with overhead.

## Distributed tracing

Only once there are actually multiple network hops worth correlating
(service A calls service B calls service C). This repo's API talks
directly to Postgres/Redis — that's not a case tracing helps with; tracing
answers "which of several services made this slow", not "which DB query
was slow" (logs/query stats already answer that).
