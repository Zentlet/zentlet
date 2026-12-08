# Observability

Add logging, metrics, or tracing because a specific production question needs answering, not as ceremony on every function.

## Logger as a port

- Depend on an abstract `Logger` (`debug | info | warn | error(context: object, message: string)`), bound to a structured logger adapter in production and a fake in tests.
- Never instantiate a logging library inside business or adapter code.

## Structured logging

- Context object first, stable dotted event name second: `logger.error({ err: error, noteId }, 'note.create_failed')`. Never interpolate values into the message.
- Event names follow `<module>.<operation>_<outcome>` so they are greppable across deploys.
- Log identifiers (ids), not identifying values. When a key embeds a user value, log only its non-identifying prefix. Never log secrets or tokens (`security.md#sessions-and-tokens`).
- Log once where the error is handled; do not log and rethrow at every layer.
- Every background task failure is logged with the ids needed to replay it.

## Correlation IDs

Worth it once one logical request spans several services or processes. A single process handling a request end to end needs nothing beyond the request id.

## Metrics

Default to RED (rate, errors, duration) for operations that matter for user-facing latency or reliability. A metric no alert or dashboard reads is overhead.

## Tracing

Only with real network fan-out (service A → B → C). Slow queries are answered by logs and query statistics, not tracing.

## Health checks

Expose liveness and readiness once something (orchestrator, load balancer, uptime monitor) consumes them. Readiness checks required dependencies only; optional infrastructure being down must not mark the app unready.
