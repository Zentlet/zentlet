import type { Provider } from '@nestjs/common';
import type { ZodTypeAny, z } from 'zod';

import { FakeLogger } from '../logger/fake-logger';
import { Logger } from '../logger/logger';
import { type RateLimitResult, RateLimitService } from '../rate-limit/rate-limit.service';
import { AiQuota } from './ai-quota';
import { AiService } from './ai.service';
import { type GenerateObjectRequest, type GenerateObjectResult, ObjectGenerator } from './object-generator';

export class FakeObjectGenerator extends ObjectGenerator {
  readonly model = 'fake-model';
  readonly requests: GenerateObjectRequest<ZodTypeAny>[] = [];
  private readonly outputs: unknown[] = [];

  answerWith(...outputs: unknown[]): void {
    this.outputs.push(...outputs);
  }

  async generate<T extends ZodTypeAny>(request: GenerateObjectRequest<T>): Promise<GenerateObjectResult<T>> {
    this.requests.push(request);
    const output = this.outputs.shift();
    if (output === undefined) {
      throw new Error('ai generation failed');
    }
    return { output: output as z.infer<T> };
  }
}

export class FakeAiRateLimit {
  readonly hits: { key: string; limit: number; windowMs: number }[] = [];
  private exhausted = false;

  exhaust(): void {
    this.exhausted = true;
  }

  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    this.hits.push({ key, limit, windowMs });
    const count = this.exhausted ? limit + 1 : this.hits.length;
    return { allowed: count <= limit, count };
  }
}

export function fakeAiProviders(generator: FakeObjectGenerator, rateLimit: FakeAiRateLimit): Provider[] {
  return [
    { provide: ObjectGenerator, useValue: generator },
    { provide: RateLimitService, useValue: rateLimit },
    { provide: Logger, useValue: new FakeLogger() },
    AiService,
    AiQuota,
  ];
}
