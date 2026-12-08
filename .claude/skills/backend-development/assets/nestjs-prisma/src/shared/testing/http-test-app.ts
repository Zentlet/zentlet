import {
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
  Injectable,
  type ModuleMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import type { AuthenticatedUser } from '../presentation/http/current-user.decorator';

const TEST_USER_HEADER = 'x-test-user-id';

type TestRequest = { headers: Record<string, string | undefined>; user?: AuthenticatedUser };

@Injectable()
class TestSessionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const httpRequest = context.switchToHttp().getRequest<TestRequest>();
    const userId = httpRequest.headers[TEST_USER_HEADER];
    if (!userId) {
      throw new UnauthorizedException({ message: 'Unauthorized' });
    }
    httpRequest.user = { id: userId };
    return true;
  }
}

export type HttpTestApp = {
  app: INestApplication;
  signedInAs: (userId: string) => Promise<ReturnType<typeof request.agent>>;
  anonymous: () => ReturnType<typeof request.agent>;
};

export async function buildHttpTestApp(metadata: Pick<ModuleMetadata, 'imports' | 'controllers' | 'providers'>): Promise<HttpTestApp> {
  const moduleRef = await Test.createTestingModule({
    imports: metadata.imports ?? [],
    controllers: metadata.controllers ?? [],
    providers: [{ provide: APP_GUARD, useClass: TestSessionGuard }, ...(metadata.providers ?? [])],
  }).compile();

  const app = moduleRef.createNestApplication({ rawBody: true });
  await app.init();

  const signedInAs = async (userId: string) => request.agent(app.getHttpServer()).set(TEST_USER_HEADER, userId);
  const anonymous = () => request.agent(app.getHttpServer());

  return { app, signedInAs, anonymous };
}
