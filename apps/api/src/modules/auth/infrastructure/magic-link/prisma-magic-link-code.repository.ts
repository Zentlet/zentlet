import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type MagicLinkCodeRecord,
  type MagicLinkCodeStore,
} from '@nestjs/authentication';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

@Injectable()
export class PrismaMagicLinkCodeRepository implements MagicLinkCodeStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ magicLinkCodes: this });
  }

  async saveMagicLinkCode(
    record: MagicLinkCodeRecord,
    maxPerEmail: number,
  ): Promise<boolean> {
    await this.prisma.magicLinkCode.create({ data: record });
    await this.prisma.magicLinkCode.deleteMany({
      where: { expiresAt: { lte: record.createdAt } },
    });

    const waitingForEmail = await this.prisma.magicLinkCode.count({
      where: { email: record.email },
    });
    if (waitingForEmail <= maxPerEmail) {
      return true;
    }

    await this.prisma.magicLinkCode.deleteMany({ where: { id: record.id } });
    return false;
  }

  attemptMagicLinkCodes(key: string): Promise<MagicLinkCodeRecord[]> {
    return this.prisma.$queryRaw<MagicLinkCodeRecord[]>`
      UPDATE "magic_link_code"
      SET "attempts" = "attempts" + 1
      WHERE "key" = ${key}
      RETURNING *
    `;
  }

  async deleteMagicLinkCode(id: string): Promise<void> {
    await this.prisma.magicLinkCode.deleteMany({ where: { id } });
  }
}
