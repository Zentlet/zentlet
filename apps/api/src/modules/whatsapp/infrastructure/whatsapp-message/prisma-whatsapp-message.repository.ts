import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { WhatsappMessageRepository } from '../../domain/whatsapp-message/whatsapp-message.repository';
import { isUniqueViolation } from '../../../../shared/infrastructure/prisma/db-errors';

@Injectable()
export class PrismaWhatsappMessageRepository extends WhatsappMessageRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async markSeenIfFirstDelivery(id: string): Promise<boolean> {
    try {
      await this.prisma.whatsappMessage.create({ data: { id } });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) {
        return false;
      }
      throw error;
    }
  }
}
