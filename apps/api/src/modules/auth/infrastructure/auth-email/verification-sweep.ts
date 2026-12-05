import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

export const MAX_PENDING_ROWS = 10_000;

// Anyone can start a login or ask for a link, so the rows these stores keep in the `verification` table
// must stay bounded: drop the expired ones, then, past the cap, the ones that expire first. Only rows
// under `prefix` are touched, never the ones better-auth still keeps there.
export async function keepVerificationBounded(
  prisma: PrismaService,
  {
    prefix,
    now,
    max = MAX_PENDING_ROWS,
  }: { prefix: string; now: Date; max?: number },
): Promise<void> {
  const ours = { identifier: { startsWith: prefix } };
  await prisma.verification.deleteMany({
    where: { ...ours, expiresAt: { lte: now } },
  });

  const excess = (await prisma.verification.count({ where: ours })) - max;
  if (excess <= 0) {
    return;
  }

  const soonest = await prisma.verification.findMany({
    where: ours,
    orderBy: { expiresAt: 'asc' },
    take: excess,
    select: { id: true },
  });
  await prisma.verification.deleteMany({
    where: { id: { in: soonest.map((row) => row.id) } },
  });
}
