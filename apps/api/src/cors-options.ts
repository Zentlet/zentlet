import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import {
  CAPTCHA_HEADER,
  LEGAL_CONSENT_HEADER,
} from './modules/auth/presentation/auth.constants';

type CorsSettings = { appUrl: string; trustedOrigins: string[] };

const ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const ALLOWED_HEADERS = ['Content-Type', CAPTCHA_HEADER, LEGAL_CONSENT_HEADER];
const EXPOSED_HEADERS = ['Retry-After'];

export function buildCorsOptions({
  appUrl,
  trustedOrigins,
}: CorsSettings): CorsOptions {
  return {
    origin: [...new Set([appUrl, ...trustedOrigins])],
    credentials: true,
    methods: ALLOWED_METHODS,
    allowedHeaders: ALLOWED_HEADERS,
    exposedHeaders: EXPOSED_HEADERS,
  };
}
