import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type MagicLinkRecord,
  type MagicLinkStore,
} from '@nestjs/authentication';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

const RECORD_NOT_FOUND = 'P2025';

@Injectable()
export class PrismaMagicLinkRepository implements MagicLinkStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ magicLinks: this });
  }

  async saveMagicLink(record: MagicLinkRecord): Promise<void> {
    await this.prisma.magicLink.create({
      data: {
        id: record.id,
        email: record.email,
        redirectTo: record.redirectTo ?? null,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      },
    });
    await this.prisma.magicLink.deleteMany({
      where: { expiresAt: { lte: record.createdAt } },
    });
  }

  async consumeMagicLink(id: string): Promise<MagicLinkRecord | undefined> {
    try {
      const row = await this.prisma.magicLink.delete({ where: { id } });
      return {
        id: row.id,
        email: row.email,
        ...(row.redirectTo ? { redirectTo: row.redirectTo } : {}),
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
      };
    } catch (error) {
      if ((error as { code?: string }).code === RECORD_NOT_FOUND) {
        return undefined;
      }
      throw error;
    }
  }
}
