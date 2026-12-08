import {
  github,
  google,
  type AuthenticationModuleOptions,
  type OidcProviderConfig,
} from '@nestjs/authentication';
import { withAppleOrigin } from './apple-trusted-origin';
import { SIGN_UP_PROVIDER_SUFFIX } from './domain/credentials/oauth-provider';

const PRODUCT_NAME = 'Zentlet';
const ACCESS_TOKEN_ISSUER = 'zentlet-api';
const ACCESS_TOKEN_AUDIENCE = 'zentlet-app';

type Credentials = {
  clientId: string | undefined;
  clientSecret: string | undefined;
};

type AuthenticationSettings = {
  trustedOrigins: string[];
  appUrl: string;
  apiBaseUrl: string | undefined;
  totpEncryptionKey?: string | undefined;
  jwtSecret: string;
  appleWebEnabled?: boolean;
  google: Credentials;
  github: Credentials;
};

// Each provider is registered twice: `<name>` signs in an existing account, and `<name>-signup` may also
// create one. The login route only starts the sign-up variant after the legal consent, and the variant
// travels with the login, so the callback cannot be turned into a sign-up by whoever calls it.
function oauthProviders({
  google: googleCredentials,
  github: githubCredentials,
}: Pick<AuthenticationSettings, 'google' | 'github'>): Record<
  string,
  OidcProviderConfig
> {
  const providers: Record<string, OidcProviderConfig> = {};
  const register = (
    name: string,
    credentials: Credentials,
    preset: typeof google,
  ) => {
    if (!credentials.clientId || !credentials.clientSecret) {
      return;
    }
    const config = preset({
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
    });
    providers[name] = config;
    providers[`${name}${SIGN_UP_PROVIDER_SUFFIX}`] = config;
  };
  register('google', googleCredentials, google);
  register('github', githubCredentials, github);
  return providers;
}

export function buildAuthenticationOptions(
  settings: AuthenticationSettings,
): AuthenticationModuleOptions {
  const providers = oauthProviders(settings);
  if (Object.keys(providers).length > 0 && !settings.apiBaseUrl) {
    throw new Error(
      'API_BASE_URL is required when Google or GitHub sign-in is configured',
    );
  }

  return {
    session: {
      absoluteTtl: '30d',
      idleTtl: '7d',
      trustedOrigins: withAppleOrigin(
        settings.trustedOrigins,
        settings.appleWebEnabled ?? false,
      ),
    },
    accessToken: {
      key: settings.jwtSecret,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      ttl: '15m',
    },
    refreshToken: { ttl: '30d', absoluteTtl: '90d' },
    ...(settings.totpEncryptionKey
      ? {
          mfa: {
            issuer: PRODUCT_NAME,
            encryption: { keys: [settings.totpEncryptionKey] },
          },
        }
      : {}),
    passkey: {
      rpId: new URL(settings.appUrl).hostname,
      rpName: PRODUCT_NAME,
      origins: [settings.appUrl],
    },
    magicLink: { url: `${settings.appUrl}/sign-in/magic`, code: true },
    emailVerification: { url: `${settings.appUrl}/verify-email` },
    passwordReset: { url: `${settings.appUrl}/reset-password` },
    oidc: {
      callbackUrl: `${settings.apiBaseUrl ?? settings.appUrl}/auth/oidc/:provider/callback`,
      providers,
      redirectAfterLogin: settings.appUrl,
    },
  };
}
