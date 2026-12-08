import { Injectable } from '@nestjs/common';
import { Prisma } from '@repo/database';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import type { Conversation } from '../../domain/whatsapp-link/whatsapp-link';
import { WhatsappLinkRepository } from '../../domain/whatsapp-link/whatsapp-link.repository';
import { toWhatsappLink } from './prisma-whatsapp-link.mapper';

@Injectable()
export class PrismaWhatsappLinkRepository extends WhatsappLinkRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByUserId(userId: string) {
    const row = await this.prisma.whatsappLink.findUnique({ where: { userId } });
    return row ? toWhatsappLink(row) : null;
  }

  async findByPhone(phone: string) {
    const row = await this.prisma.whatsappLink.findUnique({ where: { phone } });
    return row ? toWhatsappLink(row) : null;
  }

  async linkReplacingPrevious(userId: string, phone: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.whatsappLink.deleteMany({ where: { phone, userId: { not: userId } } }),
      this.prisma.whatsappLink.upsert({
        where: { userId },
        create: { userId, phone },
        update: { phone, conversation: Prisma.DbNull, conversationExpiresAt: null, createdAt: new Date() },
      }),
    ]);
  }

  async unlink(userId: string): Promise<boolean> {
    const { count } = await this.prisma.whatsappLink.deleteMany({ where: { userId } });
    return count > 0;
  }

  async saveConversation(userId: string, conversation: Conversation, expiresAt: Date): Promise<void> {
    await this.prisma.whatsappLink.updateMany({
      where: { userId },
      data: {
        conversation: conversation as unknown as Prisma.InputJsonValue,
        conversationExpiresAt: expiresAt,
        lastMessageAt: new Date(),
      },
    });
  }
}
