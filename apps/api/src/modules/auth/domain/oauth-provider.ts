export const SIGN_UP_PROVIDER_SUFFIX = '-signup';

export type OAuthProviderName = {
  provider: string;
  allowSignUp: boolean;
};

export function parseOAuthProviderName(name: string): OAuthProviderName {
  const allowSignUp = name.endsWith(SIGN_UP_PROVIDER_SUFFIX);
  return {
    provider: allowSignUp
      ? name.slice(0, -SIGN_UP_PROVIDER_SUFFIX.length)
      : name,
    allowSignUp,
  };
}
