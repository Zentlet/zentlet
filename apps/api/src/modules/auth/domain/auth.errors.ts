export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super('An account with this email already exists');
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
  constructor(readonly user: { id: string; email: string }) {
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

export class InvalidAppleIdentityError extends Error {
  constructor() {
    super('The Apple identity token is not valid for this app');
    this.name = 'InvalidAppleIdentityError';
  }
}

export class AppleLoginStateInvalidError extends Error {
  constructor() {
    super('The Apple sign-in was not started by this browser or has expired');
    this.name = 'AppleLoginStateInvalidError';
  }
}
