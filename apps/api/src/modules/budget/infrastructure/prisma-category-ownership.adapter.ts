import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { CategoryOwnershipPort } from '../domain/category-ownership.port';

@Injectable()
export class PrismaCategoryOwnershipAdapter extends CategoryOwnershipPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async belongsToUser(categoryId: string, userId: string): Promise<boolean> {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true } });
    return category !== null;
  }
}
