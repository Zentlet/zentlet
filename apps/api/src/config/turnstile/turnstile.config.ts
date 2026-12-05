import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { validateConfig } from '../validate-config';
import type { TurnstileConfig } from './turnstile-config.type';

const environmentSchema = z.object({
  TURNSTILE_SECRET_KEY: z.string().trim().min(1).optional(),
});

export function getTurnstileConfig(): TurnstileConfig {
  const env = validateConfig(process.env, environmentSchema);
  return { secretKey: env.TURNSTILE_SECRET_KEY };
}

export default registerAs<TurnstileConfig>('turnstile', getTurnstileConfig);
