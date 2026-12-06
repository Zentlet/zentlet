export type AppleIdentity = {
  subject: string;
  email: string | undefined;
  emailVerified: boolean;
};

export abstract class AppleIdentityVerifier {
  abstract verify(
    identityToken: string,
    rawNonce: string,
  ): Promise<AppleIdentity>;
}
