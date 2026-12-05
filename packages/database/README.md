# @repo/database

Prisma schema and generated client shared by the apps.

- Schema: `prisma/schema/*.prisma`. The client is generated into `src/generated` (gitignored) and built to `dist`.
- `pnpm --filter @repo/database build` generates the client and compiles it. Consumers import from `@repo/database`.
- Migrations are still owned by `apps/web`. Do not run `prisma migrate` here until that ownership formally moves.
