import {
  AuthenticationModule,
  type AuthenticationModuleOptions,
  type OidcProviderConfig,
} from '@nestjs/authentication';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import appConfig from '../../../../config/app/app.config';
import type { Email } from '../../../../shared/infrastructure/email/email';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { ResolveOAuthAccountUseCase } from '../../application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import { SignInWithPasswordUseCase } from '../../application/use-cases/sign-in-with-password/sign-in-with-password.use-case';
import { SignUpWithPasswordUseCase } from '../../application/use-cases/sign-up-with-password/sign-up-with-password.use-case';
import { buildAuthenticationOptions } from '../../authentication-options';
import { AccountRepository } from '../../domain/account/account.repository';
import { PasswordHasher } from '../../domain/password/password-hasher';
import { UserRepository } from '../../domain/user/user.repository';
import { EmailVerificationMailer } from '../../infrastructure/account-email/email-verification.mailer';
import { PasswordResetMailer } from '../../infrastructure/account-email/password-reset.mailer';
import { InMemoryAccountRepository } from '../../infrastructure/account/in-memory-account.repository';
import { FakeLogger } from '../../infrastructure/fake-logger';
import { OidcAccountLinker } from '../../infrastructure/oidc/oidc-account-linker';
import { NodePasswordHasher } from '../../infrastructure/password/node-password-hasher';
import { InMemoryUserRepository } from '../../infrastructure/user/in-memory-user.repository';
import { SessionAuth } from '../session-auth.provider';
import { AuthController } from './auth.controller';
import { EmailVerificationController } from './email-verification.controller';
import { OidcController } from './oidc.controller';
import { PasswordResetController } from './password-reset.controller';

export const APP_URL = 'https://app.example.com';
export const API_URL = 'https://api.example.com';

export type FakeIdentity = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

// An OAuth 2.0 provider whose endpoints answer from memory, standing in for Google and GitHub.
function fakeIdentityProvider() {
  const idp: { identity: FakeIdentity } = {
    identity: { sub: 'idp-subject', email_verified: true },
  };
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/json' },
    });
  const fetchStub: typeof fetch = async (input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith('/token'))
      return json({ access_token: 'access-token', token_type: 'bearer' });
    if (url.endsWith('/userinfo')) return json(idp.identity);
    return new Response('not found', { status: 404 });
  };
  const config: OidcProviderConfig = {
    kind: 'oauth2',
    clientId: 'client-id',
    clientSecret: 'client-secret',
    authorizationEndpoint: 'https://idp.example.com/authorize',
    tokenEndpoint: 'https://idp.example.com/token',
    userinfoEndpoint: 'https://idp.example.com/userinfo',
    profile: (user, { provider }) => ({
      provider,
      subject: user.sub,
      email: user.email,
      emailVerified: user.email_verified === true,
      name: user.name,
      picture: user.picture,
      claims: user,
    }),
  };
  return { idp, fetchStub, config };
}

function testOptions(
  oauth: boolean,
  fake: ReturnType<typeof fakeIdentityProvider>,
): AuthenticationModuleOptions {
  const configured = {
    clientId: oauth ? 'id' : undefined,
    clientSecret: oauth ? 'secret' : undefined,
  };
  const options = buildAuthenticationOptions({
    trustedOrigins: [],
    appUrl: APP_URL,
    apiBaseUrl: API_URL,
    google: configured,
    github: { clientId: undefined, clientSecret: undefined },
  });
  const providers = oauth
    ? { google: fake.config, 'google-signup': fake.config }
    : options.oidc?.providers;
  return {
    ...options,
    session: { ...options.session, cookie: { secure: false } },
    oidc: options.oidc && {
      ...options.oidc,
      providers: providers ?? {},
      fetch: fake.fetchStub,
      cookie: { secure: false },
    },
  };
}

export async function buildAuthTestApp({
  emailConfigured,
  oauth = false,
}: {
  emailConfigured: boolean;
  oauth?: boolean;
}) {
  const outbox: Email[] = [];
  const emailService = {
    isConfigured: () => emailConfigured,
    send: async (email: Email) => {
      outbox.push(email);
      return true;
    },
  };
  const fake = fakeIdentityProvider();

  const moduleRef = await Test.createTestingModule({
    imports: [AuthenticationModule.forRoot(testOptions(oauth, fake))],
    controllers: [
      AuthController,
      EmailVerificationController,
      PasswordResetController,
      OidcController,
    ],
    providers: [
      SessionAuth,
      EmailVerificationMailer,
      PasswordResetMailer,
      OidcAccountLinker,
      ResolveOAuthAccountUseCase,
      SignInWithPasswordUseCase,
      SignUpWithPasswordUseCase,
      { provide: UserRepository, useClass: InMemoryUserRepository },
      { provide: AccountRepository, useClass: InMemoryAccountRepository },
      { provide: PasswordHasher, useClass: NodePasswordHasher },
      { provide: EmailService, useValue: emailService },
      { provide: Logger, useClass: FakeLogger },
      {
        provide: appConfig.KEY,
        useValue: { appUrl: APP_URL, apiBaseUrl: API_URL },
      },
    ],
  }).compile();

  const app: INestApplication = moduleRef.createNestApplication();
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.init();

  return { app, outbox, idp: fake.idp };
}

export const tokenFrom = (email: Email | undefined): string => {
  const token = email?.text.match(/token=([^\s&"]+)/)?.[1];
  if (!token) throw new Error('No token link in the email');
  return token;
};
