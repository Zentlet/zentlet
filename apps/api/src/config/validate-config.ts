import type { ZodType } from 'zod';

export function validateConfig<T>(env: NodeJS.ProcessEnv, schema: ZodType<T>): T {
  const result = schema.safeParse(env);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
}
