export type AppleLoginState = {
  state: string;
  rawNonce: string;
  browserSecretHash: string;
  allowSignUp: boolean;
  redirectTo: string | undefined;
  expiresAt: Date;
};

export abstract class AppleLoginStateRepository {
  abstract save(loginState: AppleLoginState): Promise<void>;
  abstract consume(state: string): Promise<AppleLoginState | null>;
}
