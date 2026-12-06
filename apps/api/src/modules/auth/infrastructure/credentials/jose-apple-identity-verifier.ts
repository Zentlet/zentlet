import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import appleConfig from '../../../../config/apple/apple.config';
import { InvalidAppleIdentityError } from '../../domain/auth.errors';
import { APPLE_ISSUER } from '../apple/apple-issuer';
import {
  AppleIdentityVerifier,
  type AppleIdentity,
} from '../../domain/credentials/apple-identity-verifier';
import { sha256Hex } from '../../domain/credentials/sha256-hex';

const APPLE_JWKS_URL = new URL('https://appleid.apple.com/auth/keys');

@Injectable()
export class JoseAppleIdentityVerifier extends AppleIdentityVerifier {
  private readonly keys = createRemoteJWKSet(APPLE_JWKS_URL);
  private readonly audiences: string[];

  constructor(@Inject(appleConfig.KEY) config: ConfigType<typeof appleConfig>) {
    super();
    this.audiences = [config.bundleId, config.web?.serviceId].filter(
      (audience): audience is string => Boolean(audience),
    );
  }

  async verify(
    identityToken: string,
    rawNonce: string,
  ): Promise<AppleIdentity> {
    if (this.audiences.length === 0) {
      throw new InvalidAppleIdentityError();
    }

    try {
      const { payload } = await jwtVerify(identityToken, this.keys, {
        issuer: APPLE_ISSUER,
        audience: this.audiences,
        algorithms: ['RS256'],
      });

      if (!payload.sub || payload.nonce !== sha256Hex(rawNonce)) {
        throw new InvalidAppleIdentityError();
      }

      return {
        subject: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : undefined,
        emailVerified:
          payload.email_verified === true || payload.email_verified === 'true',
      };
    } catch {
      throw new InvalidAppleIdentityError();
    }
  }
}
