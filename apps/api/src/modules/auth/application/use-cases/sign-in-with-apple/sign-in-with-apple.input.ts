export type SignInWithAppleInput = {
  identityToken: string;
  rawNonce: string;
  name: string | undefined;
  allowSignUp: boolean;
};
