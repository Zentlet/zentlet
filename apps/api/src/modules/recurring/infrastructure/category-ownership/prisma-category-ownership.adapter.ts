import { Injectable } from '@nestjs/common';

import { categoryBelongsToUser } from '../../../../shared/infrastructure/prisma/category-ownership';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { CategoryOwnershipPort } from '../../domain/category-ownership.port';

@Injectable()
export class PrismaCategoryOwnershipAdapter extends CategoryOwnershipPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  belongsToUser(categoryId: string, userId: string): Promise<boolean> {
    return categoryBelongsToUser(this.prisma, categoryId, userId);
  }
}
