import { Injectable } from '@nestjs/common';

import { NotificationRepository } from '../../../domain/notification/notification.repository';
import type { FindDedupeKeysInput } from './find-dedupe-keys.input';

@Injectable()
export class FindDedupeKeysUseCase {
  constructor(private readonly notificationRepository: NotificationRepository) {}

  execute(input: FindDedupeKeysInput): Promise<string[]> {
    return this.notificationRepository.findDedupeKeysStartingWith(input.userId, input.prefix);
  }
}
