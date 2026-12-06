import { InvalidAppleIdentityError } from '../../domain/auth.errors';
import {
  AppleIdentityVerifier,
  type AppleIdentity,
} from '../../domain/credentials/apple-identity-verifier';
import { sha256Hex } from '../../domain/credentials/sha256-hex';

export class FakeAppleIdentityVerifier extends AppleIdentityVerifier {
  private readonly issued = new Map<
    string,
    { identity: AppleIdentity; hashedNonce: string }
  >();

  issueToken(identity: AppleIdentity, rawNonce: string): string {
    return this.issueTokenForHashedNonce(identity, sha256Hex(rawNonce));
  }

  issueTokenForHashedNonce(
    identity: AppleIdentity,
    hashedNonce: string,
  ): string {
    const token = `apple-token-${this.issued.size + 1}`;
    this.issued.set(token, { identity, hashedNonce });
    return token;
  }

  async verify(
    identityToken: string,
    rawNonce: string,
  ): Promise<AppleIdentity> {
    const issued = this.issued.get(identityToken);
    if (!issued || issued.hashedNonce !== sha256Hex(rawNonce)) {
      throw new InvalidAppleIdentityError();
    }
    return issued.identity;
  }
}
