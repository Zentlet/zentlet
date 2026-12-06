import { PrismaService } from './prisma.service';

export async function categoryBelongsToUser(prisma: PrismaService, categoryId: string, userId: string): Promise<boolean> {
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true } });
  return category !== null;
}
