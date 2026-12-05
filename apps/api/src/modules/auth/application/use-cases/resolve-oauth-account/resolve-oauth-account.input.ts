export type ResolveOAuthAccountInput = {
  provider: string;
  subject: string;
  email: string | undefined;
  emailVerified: boolean;
  name: string | undefined;
  image: string | undefined;
  allowSignUp: boolean;
};
