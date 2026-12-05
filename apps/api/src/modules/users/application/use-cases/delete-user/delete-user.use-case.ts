import { Injectable } from '@nestjs/common';

import { CancelSubscriptionUseCase } from '../../../../billing/application/use-cases/cancel-subscription/cancel-subscription.use-case';
import { HandOverTransactionListsUseCase } from '../../../../transaction/application/use-cases/hand-over-transaction-lists/hand-over-transaction-lists.use-case';
import { UserRepository } from '../../../domain/user/user.repository';

@Injectable()
export class DeleteUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly cancelSubscription: CancelSubscriptionUseCase,
    private readonly handOverLists: HandOverTransactionListsUseCase,
  ) {}

  async execute(userId: string): Promise<void> {
    // Cancelling comes first and is not swallowed: an account that is gone but keeps charging is worse
    // than an account that could not be deleted yet.
    await this.cancelSubscription.execute(userId, 'system');
    await this.handOverLists.execute(userId);
    await this.userRepository.delete(userId);
  }
}
