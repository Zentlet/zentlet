import type { IncomingMessage } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';

const ROUTES_WITH_LARGER_JSON_BODIES = [
  { pathPrefix: '/api/inbox/email/', limit: '4mb' },
  { pathPrefix: '/api/whatsapp/webhook', limit: '1mb' },
] as const;

function pathnameOf(request: IncomingMessage): string {
  return (request.url ?? '').split('?')[0] ?? '';
}

function hasJsonContentType(request: IncomingMessage): boolean {
  return /^application\/json\s*(;|$)/i.test(request.headers['content-type'] ?? '');
}

export function registerJsonBodyParsers(app: NestExpressApplication): void {
  for (const route of ROUTES_WITH_LARGER_JSON_BODIES) {
    app.useBodyParser('json', {
      limit: route.limit,
      type: (request: IncomingMessage) => hasJsonContentType(request) && pathnameOf(request).startsWith(route.pathPrefix),
    });
  }
  app.useBodyParser('json');
}
