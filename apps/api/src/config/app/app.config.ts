import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { AppConfig } from './app-config.type';

const DEFAULT_PORT = 3001;

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z
    .string()
    .regex(/^\d+$/, 'must be a non-negative integer')
    .transform(Number)
    .pipe(z.number().max(65535))
    .optional(),
  API_BASE_URL: z.url().optional(),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']).optional(),
});

export function getAppConfig(): AppConfig {
  const env = validateConfig(process.env, environmentSchema);

  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT ?? DEFAULT_PORT,
    apiBaseUrl: env.API_BASE_URL,
    logLevel: env.LOG_LEVEL,
  };
}

export default registerAs<AppConfig>('app', getAppConfig);
