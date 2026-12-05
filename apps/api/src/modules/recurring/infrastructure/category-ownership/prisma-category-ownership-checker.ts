import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { CategoryOwnershipChecker } from '../../domain/category-ownership/category-ownership-checker';

@Injectable()
export class PrismaCategoryOwnershipChecker extends CategoryOwnershipChecker {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async belongsToUser(categoryId: string, userId: string): Promise<boolean> {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, userId },
      select: { id: true },
    });
    return category !== null;
  }
}
