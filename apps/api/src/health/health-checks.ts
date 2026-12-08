import { Injectable } from '@nestjs/common';

import { EmailService } from '../shared/infrastructure/email/email.service';
import { KvService } from '../shared/infrastructure/kv/kv.service';
import { Logger } from '../shared/infrastructure/logger/logger';
import { PrismaService } from '../shared/infrastructure/prisma/prisma.service';

export type CheckStatus = 'ok' | 'error' | 'off';

type CheckOutcome = { status: CheckStatus; detail: string };

export type CheckResult = CheckOutcome & {
  id: string;
  name: string;
  latencyMs?: number;
};

const ok = (detail: string): CheckOutcome => ({ status: 'ok', detail });
const off = (detail: string): CheckOutcome => ({ status: 'off', detail });

@Injectable()
export class HealthChecks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kv: KvService,
    private readonly emailService: EmailService,
    private readonly logger: Logger,
  ) {}

  runDatabaseCheck(): Promise<CheckResult> {
    return this.timed('database', 'Base de datos', () => this.database());
  }

  runAll(): Promise<CheckResult[]> {
    return Promise.all([
      this.runDatabaseCheck(),
      this.timed('redis', 'Redis', () => this.redis()),
      this.timed('email', 'Correo', () => this.email()),
    ]);
  }

  private async timed(id: string, name: string, run: () => Promise<CheckOutcome>): Promise<CheckResult> {
    const startedAt = performance.now();
    const outcome = await run().catch((error: unknown): CheckOutcome => {
      this.logger.warn({ err: error, check: id }, 'health.check_failed');
      return { status: 'error', detail: 'No se pudo conectar' };
    });
    const latencyMs = outcome.status === 'off' ? undefined : Math.round(performance.now() - startedAt);
    return { id, name, ...outcome, latencyMs };
  }

  private async database(): Promise<CheckOutcome> {
    await this.prisma.$queryRaw`SELECT 1`;
    return ok('Conectada');
  }

  private async redis(): Promise<CheckOutcome> {
    if (!(await this.kv.ping())) {
      return off('Sin configurar · caché y límites en la base de datos');
    }
    return ok('Conectado');
  }

  private async email(): Promise<CheckOutcome> {
    if (!this.emailService.isConfigured()) {
      return off('Sin configurar');
    }
    return ok('Configurado');
  }
}
