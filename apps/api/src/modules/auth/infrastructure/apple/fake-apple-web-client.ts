import {
  AppleWebClient,
  type AppleAuthorizationRequest,
} from '../../domain/apple/apple-web.client';
import type { AppleIdentity } from '../../domain/credentials/apple-identity-verifier';
import type { FakeAppleIdentityVerifier } from '../credentials/fake-apple-identity-verifier';

export const FAKE_APPLE_AUTHORIZATION_URL = 'https://appleid.example/authorize';

export class FakeAppleWebClient extends AppleWebClient {
  readonly authorizations: AppleAuthorizationRequest[] = [];
  private readonly identitiesByCode = new Map<string, AppleIdentity>();

  constructor(private readonly verifier: FakeAppleIdentityVerifier) {
    super();
  }

  authorizationUrl(request: AppleAuthorizationRequest): string {
    this.authorizations.push(request);
    return `${FAKE_APPLE_AUTHORIZATION_URL}?state=${request.state}`;
  }

  grantCode(code: string, identity: AppleIdentity): void {
    this.identitiesByCode.set(code, identity);
  }

  async exchangeCode(code: string): Promise<string> {
    const identity = this.identitiesByCode.get(code);
    if (!identity) {
      throw new Error('Apple rejected the code');
    }
    const lastAuthorization = this.authorizations.at(-1);
    return this.verifier.issueTokenForHashedNonce(
      identity,
      lastAuthorization?.hashedNonce ?? '',
    );
  }
}
