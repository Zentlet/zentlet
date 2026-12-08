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
import appConfig from '../../../config/app/app.config';
import type { Email } from '../../../shared/infrastructure/email/email';
import { EmailService } from '../../../shared/infrastructure/email/email.service';
import { Logger } from '../../../shared/infrastructure/logger/logger';
import { RateLimitService } from '../../../shared/infrastructure/rate-limit/rate-limit.service';
import { CancelSubscriptionUseCase } from '../../billing/application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { HandOverTransactionListsUseCase } from '../../transaction/application/use-cases/hand-over-transaction-lists/hand-over-transaction-lists.use-case';
import { DeleteAccountUseCase } from '../application/use-cases/delete-account/delete-account.use-case';
import { DeleteUserUseCase } from '../../user/application/use-cases/delete-user/delete-user.use-case';
import { CaptchaVerifier } from '../domain/captcha-verifier';
import { NewUserOnboardingService } from '../application/services/new-user-onboarding.service';
import { LegalConsentRepository } from '../domain/consent/legal-consent.repository';
import { InMemoryLegalConsentRepository } from '../infrastructure/consent/in-memory-legal-consent.repository';
import { EnsurePrivateTransactionListUseCase } from '../../transaction/application/use-cases/ensure-private-transaction-list/ensure-private-transaction-list.use-case';
import { ResolveOAuthAccountUseCase } from '../application/use-cases/resolve-oauth-account/resolve-oauth-account.use-case';
import { SignInWithCredentialUseCase } from '../application/use-cases/sign-in-with-credential/sign-in-with-credential.use-case';
import { SignUpWithCredentialUseCase } from '../application/use-cases/sign-up-with-credential/sign-up-with-credential.use-case';
import { buildAuthenticationOptions } from '../authentication-options';
import { AccountRepository } from '../domain/account/account.repository';
import { UserRepository } from '../../user/domain/user.repository';
import { EmailVerificationMailer } from '../infrastructure/auth-email/email-verification.mailer';
import { PasswordResetMailer } from '../infrastructure/auth-email/password-reset.mailer';
import { InMemoryAccountRepository } from '../infrastructure/account/in-memory-account.repository';
import { FakeLogger } from '../../../shared/infrastructure/logger/fake-logger';
import { OidcAccountLinker } from '../infrastructure/oidc/oidc-account-linker';
import { NodePasswordHasher } from '../infrastructure/credentials/node-password-hasher';
import { InMemoryUserRepository } from '../../user/infrastructure/in-memory-user.repository';
import { SessionAuth } from '../presentation/http/session-auth.provider';
import { JwtAuth } from '../presentation/http/jwt-auth.provider';
import { TokenController } from '../presentation/http/token.controller';
import { AuthController } from '../presentation/http/auth.controller';
import { EmailVerificationController } from '../presentation/http/email-verification.controller';
import { GetCurrentAccountUseCase } from '../application/use-cases/get-current-account/get-current-account.use-case';
import { AppleController } from '../presentation/http/apple.controller';
import { SignInWithAppleUseCase } from '../application/use-cases/sign-in-with-apple/sign-in-with-apple.use-case';
import { AppleIdentityVerifier } from '../domain/credentials/apple-identity-verifier';
import { FakeAppleIdentityVerifier } from '../infrastructure/credentials/fake-apple-identity-verifier';
import { AppleWebController } from '../presentation/http/apple-web.controller';
import { AppleWebLoginService } from '../application/services/apple-web-login.service';
import { AppleWebClient } from '../domain/apple/apple-web.client';
import { AppleLoginStateRepository } from '../domain/apple/apple-login-state.repository';
import { FakeAppleWebClient } from '../infrastructure/apple/fake-apple-web-client';
import { InMemoryAppleLoginStateRepository } from '../infrastructure/apple/in-memory-apple-login-state.repository';
import { MfaController } from '../presentation/http/mfa.controller';
import { PasskeyController } from '../presentation/http/passkey.controller';
import { MagicLinkController } from '../presentation/http/magic-link.controller';
import { PasskeyAccounts } from '../infrastructure/passkey/passkey-accounts';
import { MagicLinkMailer } from '../infrastructure/magic-link/magic-link.mailer';
import { OidcController } from '../presentation/http/oidc.controller';
import { PasswordResetController } from '../presentation/http/password-reset.controller';

export class FakeCaptchaVerifier extends CaptchaVerifier {
  isEnabled = false;
  validToken = 'valid-captcha';

  async verify(token: string | undefined): Promise<boolean> {
    return token === this.validToken;
  }
}

class CountingRateLimitService {
  enforcing = false;
  readonly keys: string[] = [];
  private readonly counts = new Map<string, number>();

  async hit(key: string, limit: number) {
    this.keys.push(key);
    if (!this.enforcing) {
      return { allowed: true, count: 0 };
    }
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return { allowed: count <= limit, count };
  }
}

export const APP_URL = 'https://app.example.com';
export const API_URL = 'https://api.example.com';

export type FakeIdentity = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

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
    if (url.endsWith('/token')) {
      return json({ access_token: 'access-token', token_type: 'bearer' });
    }
    if (url.endsWith('/userinfo')) {
      return json(idp.identity);
    }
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

export const TEST_TOTP_ENCRYPTION_KEY =
  'test-totp-encryption-key-0123456789abcdef';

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
    totpEncryptionKey: TEST_TOTP_ENCRYPTION_KEY,
    jwtSecret: 'test-jwt-secret-'.padEnd(32, 'x'),
    appleWebEnabled: true,
  });
  const providers = oauth
    ? { google: fake.config, 'google-signup': fake.config }
    : options.oidc?.providers;
  return {
    ...options,
    session: { ...options.session, cookie: { secure: false } },
    magicLink: options.magicLink && {
      ...options.magicLink,
      cookie: { secure: false },
    },
    passkey: options.passkey && {
      ...options.passkey,
      cookie: { secure: false },
    },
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
  const emailFaults = { failSend: false };
  const emailService = {
    isConfigured: () => emailConfigured,
    send: async (email: Email) => {
      if (emailFaults.failSend) {
        throw new Error('smtp down');
      }
      outbox.push(email);
      return true;
    },
  };
  const fake = fakeIdentityProvider();
  const captcha = new FakeCaptchaVerifier();
  const accountCleanup = {
    calls: [] as string[],
    failCancel: false,
    cancelSubscription: {
      execute: async (userId: string, source: string) => {
        if (accountCleanup.failCancel) {
          throw new Error('gateway down');
        }
        accountCleanup.calls.push(`cancel:${userId}:${source}`);
        return true;
      },
    },
    handOverLists: {
      execute: async (userId: string) => {
        accountCleanup.calls.push(`hand-over:${userId}`);
        return { handedOver: [], deletedListIds: [] };
      },
    },
  };
  const legalConsents = new InMemoryLegalConsentRepository();
  const privateLists = {
    created: [] as string[],
    execute: async (userId: string) => void privateLists.created.push(userId),
  };
  const rateLimiter = new CountingRateLimitService();
  const appleIdentities = new FakeAppleIdentityVerifier();
  const appleWebClient = new FakeAppleWebClient(appleIdentities);

  const moduleRef = await Test.createTestingModule({
    imports: [AuthenticationModule.forRoot(testOptions(oauth, fake))],
    controllers: [
      AuthController,
      TokenController,
      EmailVerificationController,
      PasswordResetController,
      OidcController,
      AppleController,
      AppleWebController,
      MfaController,
      PasskeyController,
      MagicLinkController,
    ],
    providers: [
      PasskeyAccounts,
      MagicLinkMailer,
      SessionAuth,
      JwtAuth,
      EmailVerificationMailer,
      PasswordResetMailer,
      OidcAccountLinker,
      ResolveOAuthAccountUseCase,
      SignInWithCredentialUseCase,
      SignInWithAppleUseCase,
      GetCurrentAccountUseCase,
      AppleWebLoginService,
      { provide: AppleWebClient, useValue: appleWebClient },
      {
        provide: AppleLoginStateRepository,
        useClass: InMemoryAppleLoginStateRepository,
      },
      { provide: AppleIdentityVerifier, useValue: appleIdentities },
      SignUpWithCredentialUseCase,
      DeleteAccountUseCase,
      DeleteUserUseCase,
      NewUserOnboardingService,
      { provide: LegalConsentRepository, useValue: legalConsents },
      { provide: EnsurePrivateTransactionListUseCase, useValue: privateLists },
      {
        provide: CancelSubscriptionUseCase,
        useValue: accountCleanup.cancelSubscription,
      },
      {
        provide: HandOverTransactionListsUseCase,
        useValue: accountCleanup.handOverLists,
      },
      { provide: UserRepository, useClass: InMemoryUserRepository },
      { provide: AccountRepository, useClass: InMemoryAccountRepository },
      NodePasswordHasher,
      { provide: EmailService, useValue: emailService },
      { provide: Logger, useClass: FakeLogger },
      { provide: CaptchaVerifier, useValue: captcha },
      { provide: RateLimitService, useValue: rateLimiter },
      {
        provide: appConfig.KEY,
        useValue: { appUrl: APP_URL, apiBaseUrl: API_URL },
      },
    ],
  }).compile();

  const app: INestApplication = moduleRef.createNestApplication();
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.init();

  return {
    app,
    outbox,
    emailFaults,
    idp: fake.idp,
    captcha,
    rateLimiter,
    accountCleanup,
    legalConsents,
    privateLists,
    appleIdentities,
    appleWebClient,
  };
}

export const tokenFrom = (email: Email | undefined): string => {
  const token = email?.text.match(/token=([^\s&"]+)/)?.[1];
  if (!token) {
    throw new Error('No token link in the email');
  }
  return token;
};
