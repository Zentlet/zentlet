import type { User } from '../../users/domain/user/user';

export class EmailAlreadyRegisteredError extends Error {
  constructor(email: string) {
    super(`An account with email "${email}" already exists`);
    this.name = 'EmailAlreadyRegisteredError';
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password');
    this.name = 'InvalidCredentialsError';
  }
}

export class LegalConsentRequiredError extends Error {
  constructor() {
    super('Legal consent is required');
    this.name = 'LegalConsentRequiredError';
  }
}

export class EmailNotVerifiedError extends Error {
  constructor(readonly user: User) {
    super('Email is not verified');
    this.name = 'EmailNotVerifiedError';
  }
}

export class OAuthEmailNotVerifiedError extends Error {
  constructor() {
    super('The provider did not return a verified email');
    this.name = 'OAuthEmailNotVerifiedError';
  }
}

export class OAuthLinkRequiresVerifiedEmailError extends Error {
  constructor() {
    super('An account with this email exists but its email is not verified');
    this.name = 'OAuthLinkRequiresVerifiedEmailError';
  }
}

export class OAuthSignUpDisabledError extends Error {
  constructor() {
    super('No account exists for this identity and sign-up was not requested');
    this.name = 'OAuthSignUpDisabledError';
  }
}

export class InvalidPasswordError extends Error {
  constructor() {
    super('Invalid password');
    this.name = 'InvalidPasswordError';
  }
}

export class SessionNotFreshError extends Error {
  constructor() {
    super('Sign in again to delete the account');
    this.name = 'SessionNotFreshError';
  }
}
