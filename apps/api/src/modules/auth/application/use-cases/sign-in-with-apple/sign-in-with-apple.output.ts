import type { Session } from '../../../domain/session/session';
import type { User } from '../../../domain/user/user';

export type SignInWithAppleOutput = {
  user: User;
  session: Session;
};
