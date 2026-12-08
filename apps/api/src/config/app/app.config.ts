import { randomBytes } from 'node:crypto';
import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { AppConfig } from './app-config.type';

const DEFAULT_PORT = 3001;
const DEFAULT_APP_URL = 'http://localhost:3000';

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z
      .string()
      .regex(/^\d+$/, 'must be a non-negative integer')
      .transform(Number)
      .pipe(z.number().max(65535))
      .optional(),
    API_BASE_URL: z.url().optional(),
    TRUSTED_ORIGINS: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? '')
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.url())),
    APP_URL: z.url().optional(),
    TRUST_PROXY_HOPS: z
      .string()
      .regex(/^\d+$/, 'must be a non-negative integer')
      .transform(Number)
      .pipe(z.number().max(10))
      .optional(),
    TOTP_ENCRYPTION_KEY: z.string().min(32).optional(),
    JWT_SECRET: z.string().min(32).optional(),
    LOG_LEVEL: z
      .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
      .optional(),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV !== 'production') {
      return;
    }
    if (!env.APP_URL) {
      context.addIssue({
        code: 'custom',
        path: ['APP_URL'],
        message: 'is required in production',
      });
    }
    if (!env.TOTP_ENCRYPTION_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['TOTP_ENCRYPTION_KEY'],
        message:
          'is required in production, otherwise two-factor authentication is silently off',
      });
    }
    if (!env.JWT_SECRET) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message:
          'is required in production, otherwise mobile sessions end on every restart',
      });
    }
  });

export function getAppConfig(): AppConfig {
  const env = validateConfig(process.env, environmentSchema);

  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT ?? DEFAULT_PORT,
    apiBaseUrl: env.API_BASE_URL?.replace(/\/+$/, ''),
    logLevel: env.LOG_LEVEL,
    trustedOrigins: env.TRUSTED_ORIGINS,
    appUrl: (env.APP_URL ?? DEFAULT_APP_URL).replace(/\/+$/, ''),
    trustProxyHops: env.TRUST_PROXY_HOPS ?? 0,
    totpEncryptionKey: env.TOTP_ENCRYPTION_KEY,
    jwtSecret: env.JWT_SECRET ?? randomBytes(32).toString('hex'),
  };
}

export default registerAs<AppConfig>('app', getAppConfig);
