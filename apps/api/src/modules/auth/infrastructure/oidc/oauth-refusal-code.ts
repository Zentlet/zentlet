import {
  OAuthEmailNotVerifiedError,
  OAuthLinkRequiresVerifiedEmailError,
  OAuthSignUpDisabledError,
} from '../../domain/auth.errors';

export const OAUTH_ERROR_CODES = {
  signUpDisabled: 'signup_disabled',
  accountNotLinked: 'account_not_linked',
  emailNotVerified: 'email_not_verified',
  linkNotSupported: 'link_not_supported',
} as const;

export function oauthRefusalCode(error: unknown): string | undefined {
  if (error instanceof OAuthSignUpDisabledError) {
    return OAUTH_ERROR_CODES.signUpDisabled;
  }
  if (error instanceof OAuthLinkRequiresVerifiedEmailError) {
    return OAUTH_ERROR_CODES.accountNotLinked;
  }
  if (error instanceof OAuthEmailNotVerifiedError) {
    return OAUTH_ERROR_CODES.emailNotVerified;
  }
  return undefined;
}
