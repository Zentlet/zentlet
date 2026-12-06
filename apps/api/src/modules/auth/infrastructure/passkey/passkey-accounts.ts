import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasskeyHandler,
  type PasskeyAccount,
} from '@nestjs/authentication';
import { UserRepository } from '../../../users/domain/user.repository';

@Injectable()
export class PasskeyAccounts extends PasskeyHandler {
  constructor(
    private readonly userRepository: UserRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passkey', this);
  }

  async resolveUser(userId: string): Promise<PasskeyAccount | null> {
    const user = await this.userRepository.findById(userId);
    return user ? { id: user.id } : null;
  }
}
