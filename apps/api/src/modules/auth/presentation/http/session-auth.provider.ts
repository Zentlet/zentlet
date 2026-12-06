import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { UserRepository } from '../../../user/domain/user.repository';
import type { User } from '../../../user/domain/user';

@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    private readonly userRepository: UserRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate(session: SessionRecord) {
    return this.userRepository.findById(session.userId);
  }
}
