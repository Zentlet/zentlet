import type { Session } from '../../../domain/session/session';
import type { User } from '../../../../users/domain/user/user';

export type SignInWithAppleOutput = {
  user: User;
  session: Session;
};
