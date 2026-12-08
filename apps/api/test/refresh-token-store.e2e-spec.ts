import { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service';
import { PrismaRefreshTokenRepository } from '../src/modules/auth/infrastructure/session/prisma-refresh-token.repository';
import { FakeLogger } from '../src/shared/infrastructure/logger/fake-logger';

const connectionString = process.env.DATABASE_URL;

describe.runIf(connectionString)('PrismaRefreshTokenRepository (database)', () => {
  const prisma = new PrismaService({ url: connectionString ?? '' }, new FakeLogger());

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const cases = authenticationStoreContract(
    () => ({
      refreshTokens: new PrismaRefreshTokenRepository(prisma, new AuthenticationStorage()),
    }),
    { concurrent: true },
  ).filter((contractCase) => contractCase.contract === 'refreshTokens');

  it.each(cases.map((contractCase) => [contractCase.name, contractCase] as const))('%s', async (_name, contractCase) => {
    await contractCase.run();
  });
});
