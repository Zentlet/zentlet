# NestJS + Prisma specifics

Framework mechanisms wire presentation to application; none of them holds a business rule.

## Mechanisms and layers

| Mechanism | Responsibility | Layer |
|---|---|---|
| Module (`@Module`) | DI wiring: providers, imports, exports | Composition, not a layer |
| Provider | Anything injectable: use case, adapter, shared service | Application or infrastructure |
| Guard | May this request proceed (authN, machine secrets, abuse) | Presentation |
| Pipe | Validate/transform raw input shape | Presentation |
| Interceptor | Wrap the handler: reshape, time, cache | Presentation |
| Exception filter | Map thrown errors to a global response shape | Presentation |
| Middleware | Before routing (body limits, raw body) | Presentation, outermost |
| Custom decorator | Attach metadata or extract a param (`@CurrentUser()`, `@Public()`) | Presentation |
| Custom provider (`useClass`/`useValue`/`useFactory`) | Bind a port to an adapter, possibly by config | Wiring |
| Lifecycle hook (`OnModuleInit`) | Connect, warm, schedule at boot | Infrastructure |

Request order: middleware → guard → interceptor (before) → pipe → handler → interceptor (after) → filter (on throw).

## Module wiring

- Ports are abstract classes so they exist at runtime as DI tokens; bind them with `{ provide: NoteRepository, useClass: PrismaNoteRepository }`.
- List every use case in `providers`; export only the use cases other modules call; re-export them from the module's `index.ts`.
- Use cases and adapters carry `@Injectable()`; adapters call `super()` in their constructor.
- Keep `@Injectable()` on abstract base classes whose subclasses inherit the constructor: TypeScript emits `design:paramtypes` only for decorated classes, and removing it breaks injection in every subclass at runtime.
- Choose adapters by configuration in a `useFactory` provider when optional infrastructure is env-gated.

## Circular module wiring

When two modules' adapters call each other's exported use cases:

- Each side depends only on its own domain port; the cycle exists only in module imports.
- Break it with `imports: [forwardRef(() => OtherModule)]` on both sides.
- If a provider still resolves as `undefined`, inject it with `@Inject(forwardRef(() => OtherUseCase))`.
- Try moving the shared concept to its owning module before accepting the cycle (`architecture.md#circular-dependencies`).

## Guards

- Authentication is a global guard (`APP_GUARD`); routes opt out with `@Public()`.
- Read metadata with `reflector.getAllAndOverride(KEY, [context.getHandler(), context.getClass()])`, never `.get(KEY, handler)`, so moving the decorator to the class keeps working.
- Machine endpoints (cron, internal) use a bearer-secret guard: timing-safe comparison, missing configured secret rejects, 401 `{ message: 'Unauthorized' }`.
- Compose cheap guards before expensive ones in `@UseGuards(...)`.

## Pipes and validation

- Per-route schema pipe: `@Body(new UnprocessableEntitySchemaPipe(createNoteSchema, 'Invalid body'))` parses with the schema and throws 422 `{ message: '<path>: <issue>' }` from the first issue (`assets/nestjs-prisma/shared/unprocessable-entity-schema.pipe.ts`).
- Format validation is a pipe's job; business validation (may this email sign up again) is the use case's.
- Configure body size limits and raw body (for signature verification) at bootstrap.

## Controllers

- Constructor-inject use cases, named after the operation (`createNote`, `listNotes`).
- Each handler: take the user from `@CurrentUser()`, call one use case, map the result with `to<Entity>Response`, attach `.catch(rethrowAs<Module>HttpException)`.
- Choose 201 vs 200 for idempotent creates with `@Res({ passthrough: true }) response` and `response.status(...)`; use `@HttpCode(HttpStatus.NO_CONTENT)` for deletes.

## Prisma

- One injected `PrismaService` (pooled); never construct another client.
- Only infrastructure adapters import Prisma types; map rows with `toDomain`.
- Owner-scoped writes: `updateMany` / `deleteMany` with `{ id, userId }` in `where`; `count === 0` means not found or not owned.
- Multi-step guarded writes: interactive `prisma.$transaction(async (tx) => { ... })`, returning a named union.
- Known errors by code via shared helpers: `P2002` unique violation, `P2003` foreign-key violation, `P2025` record not found (`assets/nestjs-prisma/shared/db-errors.ts`).
- JSON columns: write `Prisma.DbNull` for null; read through a zod schema with `.catch(null)`.
- Migrations: edit the schema, run `prisma migrate dev --name <change>`; ask before anything that resets the database; `--create-only` only when the user explicitly asks to adjust generated SQL.

## Configuration

Register namespaced configs with `@nestjs/config`, validate each with a zod schema at boot, and make optional integrations all-or-none groups of variables.

## Testing

- Use cases: construct by hand with in-memory adapters; no `Test.createTestingModule`.
- Controllers: a shared `buildHttpTestApp({ controllers, providers })` helper that boots the real auth/session module, registers the controller with its use cases and `{ provide: Port, useValue: inMemoryAdapter }`, applies the same global pipes as production, and returns `{ app, signedInAs(userId) }` where `signedInAs` yields a `supertest` agent holding a real session (via a test-only sign-in route). Close `app` in `afterEach`.
- Prefer signing in through the real auth module over stubbing the auth guard; the stub variant in `assets/nestjs-prisma/shared/http-test-app.ts` is only a starting point for projects without session auth yet.
- Separate configs: unit `*.spec.ts`, e2e `*.e2e-spec.ts`, integration with its own database.
