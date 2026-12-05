import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { DatabaseConfig } from './database-config.type';

const environmentSchema = z.object({
  DATABASE_URL: z.string().min(1),
});

export function getDatabaseConfig(): DatabaseConfig {
  const env = validateConfig(process.env, environmentSchema);
  return { url: env.DATABASE_URL };
}

export default registerAs<DatabaseConfig>('database', getDatabaseConfig);
