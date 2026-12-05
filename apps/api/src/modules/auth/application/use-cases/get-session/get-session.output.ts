import type { Session } from '../../../domain/session/session';
import type { User } from '../../../domain/user/user';

export type GetSessionOutput = {
  user: User;
  session: Session;
} | null;
