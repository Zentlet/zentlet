import { PrismaPg } from '@prisma/adapter-pg';
import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { PrismaClient } from '@repo/database';
import databaseConfig from '../../../config/database/database.config';
import { Logger } from '../logger/logger';

const SLOW_QUERY_MS = 500;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(databaseConfig.KEY) config: ConfigType<typeof databaseConfig>, logger: Logger) {
    super({
      adapter: new PrismaPg({ connectionString: config.url }),
      log: [{ emit: 'event', level: 'query' }],
    });
    // only the parameterized SQL: values (amounts, descriptions) never leave
    this.$on('query' as never, (event: { duration: number; query: string }) => {
      if (event.duration < SLOW_QUERY_MS) return;
      logger.warn({ durationMs: event.duration, query: event.query.slice(0, 1000) }, 'db.slow_query');
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
