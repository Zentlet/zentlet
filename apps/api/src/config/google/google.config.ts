import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { allOrNoneSet } from '../all-or-none';
import { validateConfig } from '../validate-config';
import type { GoogleConfig } from './google-config.type';

const VARIABLES = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] as const;

const environmentSchema = z
  .object({
    GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  })
  .refine(allOrNoneSet(VARIABLES), {
    message: 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together',
    path: ['GOOGLE_CLIENT_ID'],
  });

export function getGoogleConfig(): GoogleConfig {
  const env = validateConfig(process.env, environmentSchema);
  return { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
}

export default registerAs<GoogleConfig>('google', getGoogleConfig);
