import { Injectable } from '@nestjs/common';
import { UserRepository } from '../../../../user/domain/user.repository';
import { AccountRepository } from '../../../domain/account/account.repository';
import type { GetCurrentAccountInput } from './get-current-account.input';
import type { GetCurrentAccountOutput } from './get-current-account.output';

@Injectable()
export class GetCurrentAccountUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accountRepository: AccountRepository,
  ) {}

  async execute(
    input: GetCurrentAccountInput,
  ): Promise<GetCurrentAccountOutput> {
    const [credential, onboardingCompletedAt] = await Promise.all([
      this.accountRepository.findCredentialByUserId(input.userId),
      this.userRepository.findOnboardingCompletedAt(input.userId),
    ]);

    return {
      hasPassword: Boolean(credential?.password),
      onboardingCompletedAt,
    };
  }
}
