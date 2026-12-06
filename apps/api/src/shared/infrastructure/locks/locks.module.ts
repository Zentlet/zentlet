import { Module } from '@nestjs/common';
import { LocksModule as NestLocksModule } from '@nestjs/locks';

import { PrismaLockStore } from './prisma-lock-store';

@Module({
  imports: [NestLocksModule.forRoot()],
  providers: [PrismaLockStore],
})
export class LocksModule {}
