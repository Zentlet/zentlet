import {
  Controller,
  HttpCode,
  type INestApplication,
  type ModuleMetadata,
  Param,
  Post,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { AuthenticationModule, type AuthenticationModuleOptions, Public, SignInService } from '@nestjs/authentication';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { seconds, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';

import { buildAuthenticationOptions } from '../../modules/auth/authentication-options';
import { SessionAuth } from '../../modules/auth/presentation/http/session-auth.provider';
import { UserRepository } from '../../modules/user/domain/user.repository';
import { InMemoryUserRepository } from '../../modules/user/infrastructure/in-memory-user.repository';

const TEST_SIGN_IN_PATH = 'test-only/sign-in';

@Controller(TEST_SIGN_IN_PATH)
class TestOnlySignInController {
  constructor(private readonly signInService: SignInService) {}

  @Public()
  @Post(':userId')
  @HttpCode(204)
  async signIn(@Param('userId') userId: string): Promise<void> {
    await this.signInService.signIn(userId, { method: 'password' });
  }
}

function sessionOnlyAuthenticationOptions(): AuthenticationModuleOptions {
  const noOAuthCredentials = { clientId: undefined, clientSecret: undefined };
  const productionOptions = buildAuthenticationOptions({
    trustedOrigins: [],
    appUrl: 'http://localhost:3000',
    apiBaseUrl: 'http://localhost:3001',
    google: noOAuthCredentials,
    github: noOAuthCredentials,
    jwtSecret: 'session-only-test-app'.padEnd(32, 'x'),
  });
  return { session: { ...productionOptions.session, cookie: { secure: false } } };
}

export type HttpTestApp = {
  app: INestApplication;
  signedInAs: (userId: string) => Promise<ReturnType<typeof request.agent>>;
};

export type HttpTestAppMetadata = Pick<ModuleMetadata, 'imports' | 'controllers' | 'providers'> & {
  globalThrottleLimitPerMinute?: number;
};

function globalThrottle(limitPerMinute: number | undefined): Pick<ModuleMetadata, 'imports' | 'providers'> {
  if (limitPerMinute === undefined) {
    return { imports: [], providers: [] };
  }
  return {
    imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: seconds(60), limit: limitPerMinute }] })],
    providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
  };
}

export async function buildHttpTestApp(metadata: HttpTestAppMetadata): Promise<HttpTestApp> {
  const users = new InMemoryUserRepository();
  const throttle = globalThrottle(metadata.globalThrottleLimitPerMinute);
  const moduleRef = await Test.createTestingModule({
    imports: [
      AuthenticationModule.forRoot(sessionOnlyAuthenticationOptions()),
      ...(throttle.imports ?? []),
      ...(metadata.imports ?? []),
    ],
    controllers: [TestOnlySignInController, ...(metadata.controllers ?? [])],
    providers: [
      SessionAuth,
      { provide: UserRepository, useValue: users },
      ...(throttle.providers ?? []),
      ...(metadata.providers ?? []),
    ],
  }).compile();

  const app = moduleRef.createNestApplication({ rawBody: true });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.init();

  const signedInAs = async (userId: string) => {
    const now = new Date();
    await users.create({
      id: userId,
      email: `${userId}@example.com`,
      name: userId,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    });
    const agent = request.agent(app.getHttpServer());
    await agent.post(`/${TEST_SIGN_IN_PATH}/${userId}`).expect(204);
    return agent;
  };

  return { app, signedInAs };
}
