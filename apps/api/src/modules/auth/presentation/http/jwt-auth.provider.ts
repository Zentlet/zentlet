import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UserRepository } from '../../../user/domain/user.repository';
import type { User } from '../../../user/domain/user';

const AFTER_SESSION_COOKIE = 1;

@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  constructor(
    private readonly userRepository: UserRepository,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'zentlet' });
    registry.registerProvider(this, { order: AFTER_SESSION_COOKIE });
  }

  validate(claims: JwtClaims) {
    if (!claims.sub) {
      return null;
    }
    return this.userRepository.findById(claims.sub);
  }
}
