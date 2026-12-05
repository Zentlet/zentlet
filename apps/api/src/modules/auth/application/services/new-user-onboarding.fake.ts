import type { EnsurePrivateTransactionListUseCase } from '../../../transaction/application/use-cases/ensure-private-transaction-list/ensure-private-transaction-list.use-case';
import type { UserRepository } from '../../../users/domain/user/user.repository';
import { InMemoryLegalConsentRepository } from '../../infrastructure/consent/in-memory-legal-consent.repository';
import type { LogContext } from '../../../../shared/infrastructure/logger/logger';
import { FakeLogger } from '../../../../shared/infrastructure/logger/fake-logger';
import { NewUserOnboardingService } from './new-user-onboarding.service';

class RecordingLogger extends FakeLogger {
  readonly errors: string[] = [];

  override error(_context: LogContext, message: string): void {
    this.errors.push(message);
  }
}

export function buildFakeOnboarding(userRepository: UserRepository) {
  const legalConsents = new InMemoryLegalConsentRepository();
  const privateLists = {
    created: [] as string[],
    failWith: null as Error | null,
    execute: async (userId: string) => {
      if (privateLists.failWith) {
        throw privateLists.failWith;
      }
      privateLists.created.push(userId);
    },
  };
  const logger = new RecordingLogger();
  const service = new NewUserOnboardingService(
    userRepository,
    legalConsents,
    privateLists as unknown as EnsurePrivateTransactionListUseCase,
    logger,
  );
  return { service, legalConsents, privateLists, logger };
}
