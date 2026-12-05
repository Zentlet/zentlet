import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordResetHandler,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { AccountRepository } from '../../domain/account/account.repository';
import { PasswordHasher } from '../../domain/credentials/password-hasher';
import { UserRepository } from '../../../users/domain/user/user.repository';
import { resetPasswordEmail } from './account-emails';

@Injectable()
export class PasswordResetMailer extends PasswordResetHandler {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly emailService: EmailService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string) {
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      return null;
    }
    const credential = await this.accountRepository.findCredentialByUserId(
      user.id,
    );
    return {
      id: user.id,
      email: user.email,
      passwordHash: credential?.password ?? null,
    };
  }

  async send(link: PasswordResetLink): Promise<void> {
    const user = await this.userRepository.findById(link.userId);
    await this.emailService.send(
      resetPasswordEmail({
        to: link.email,
        name: user?.name ?? '',
        url: link.url,
      }),
    );
  }

  hashPassword(password: string): Promise<string> {
    return this.passwordHasher.hash(password);
  }

  updatePassword(userId: string, passwordHash: string): Promise<void> {
    return this.accountRepository.setCredentialPassword(userId, passwordHash);
  }
}
