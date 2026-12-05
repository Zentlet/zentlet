import { AuthenticationModule } from '@nestjs/authentication';
import {
  Global,
  type INestApplication,
  Module,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import appConfig from '../../config/app/app.config';
import turnstileConfig from '../../config/turnstile/turnstile.config';
import { RateLimitService } from '../../shared/infrastructure/rate-limit/rate-limit.service';
import { EmailService } from '../../shared/infrastructure/email/email.service';
import { Logger } from '../../shared/infrastructure/logger/logger';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service';
import { AppleIdentityVerifier } from './domain/credentials/apple-identity-verifier';
import { AuthModule } from './auth.module';
import { buildAuthenticationOptions } from './authentication-options';
import { FakeLogger } from '../../shared/infrastructure/logger/fake-logger';

const none = { clientId: undefined, clientSecret: undefined };

// What PrismaModule, EmailModule and LoggerModule provide globally in the real application.
@Global()
@Module({
  providers: [
    { provide: PrismaService, useValue: {} },
    {
      provide: EmailService,
      useValue: { isConfigured: () => false, send: async () => true },
    },
    { provide: Logger, useClass: FakeLogger },
    {
      provide: RateLimitService,
      useValue: { hit: async () => ({ allowed: true, count: 0 }) },
    },
    { provide: turnstileConfig.KEY, useValue: { secretKey: undefined } },
    { provide: appConfig.KEY, useValue: { appUrl: 'https://app.example.com' } },
  ],
  exports: [
    RateLimitService,
    turnstileConfig.KEY,
    PrismaService,
    EmailService,
    Logger,
    appConfig.KEY,
  ],
})
class InfrastructureStubModule {}

describe('AuthModule (production wiring)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        InfrastructureStubModule,
        AuthenticationModule.forRoot(
          buildAuthenticationOptions({
            trustedOrigins: [],
            appUrl: 'https://app.example.com',
            apiBaseUrl: undefined,
            google: none,
            github: none,
          }),
        ),
        AuthModule,
      ],
    })
      .overrideProvider(AppleIdentityVerifier)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('starts: every feature of the authentication module has its handler and store registered', () => {
    expect(app).toBeDefined();
  });

  it.each([
    ['sign-in', 'post', '/auth/sign-in'],
    ['sign-up', 'post', '/auth/sign-up'],
    ['sign-out', 'post', '/auth/sign-out'],
    ['email verification', 'post', '/auth/email/verify'],
    ['password reset', 'post', '/auth/password/forgot'],
    ['account deletion', 'delete', '/me'],
    ['oauth login', 'get', '/auth/oidc/google/login'],
    ['oauth callback', 'get', '/auth/oidc/google/callback'],
  ] as const)('exposes the %s route', async (_name, method, path) => {
    const response = await request(app.getHttpServer())[method](path);

    const message: unknown = response.body?.message;
    const isUnroutedPath =
      typeof message === 'string' && message.startsWith('Cannot ');

    expect(isUnroutedPath).toBe(false);
  });
});
