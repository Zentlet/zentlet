import { Injectable } from '@nestjs/common';

import { PrivateListPort } from '../../domain/private-list.port';

@Injectable()
export class InMemoryPrivateListAdapter extends PrivateListPort {
  private readonly privateListIds = new Map<string, string>();

  async idFor(userId: string): Promise<string> {
    const existing = this.privateListIds.get(userId);
    if (existing) {
      return existing;
    }
    const created = crypto.randomUUID();
    this.privateListIds.set(userId, created);
    return created;
  }
}
