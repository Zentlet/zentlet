import { Injectable } from '@nestjs/common';

import { UserRepository } from '../../../domain/user.repository';

@Injectable()
export class CompleteOnboardingUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute(userId: string): Promise<void> {
    await this.userRepository.markOnboardingCompletedOnce(userId, new Date());
  }
}
