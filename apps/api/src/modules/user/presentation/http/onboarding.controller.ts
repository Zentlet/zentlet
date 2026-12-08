import { CurrentUser } from '@nestjs/authentication';
import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { CompleteOnboardingUseCase } from '../../application/use-cases/complete-onboarding/complete-onboarding.use-case';
import type { User } from '../../domain/user';

@Controller('api/account/onboarding')
export class OnboardingController {
  constructor(private readonly completeOnboarding: CompleteOnboardingUseCase) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async complete(@CurrentUser() user: User): Promise<void> {
    await this.completeOnboarding.execute(user.id);
  }
}
