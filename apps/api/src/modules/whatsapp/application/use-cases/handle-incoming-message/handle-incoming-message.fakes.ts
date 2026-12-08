import type { ZodTypeAny, z } from 'zod';

import { AiQuota } from '../../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../../shared/infrastructure/ai/ai.service';
import { ObjectGenerator, type GenerateObjectRequest, type GenerateObjectResult } from '../../../../../shared/infrastructure/ai/object-generator';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import type { RateLimitService } from '../../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { WhatsappLedger, type RecordableMovement, type WhatsappCategory } from '../../../domain/whatsapp-ledger/whatsapp-ledger';
import { WhatsappMessenger, type WhatsappMedia } from '../../../domain/whatsapp-messenger';
import { InMemoryWhatsappLinkCodeRepository } from '../../../infrastructure/whatsapp-link-code/in-memory-whatsapp-link-code.repository';
import { InMemoryWhatsappLinkRepository } from '../../../infrastructure/whatsapp-link/in-memory-whatsapp-link.repository';
import { InMemoryWhatsappMessageRepository } from '../../../infrastructure/whatsapp-message/in-memory-whatsapp-message.repository';
import { WhatsappMediaInterpreter } from '../../interpretation/whatsapp-media-interpreter';
import { ConsumeLinkCodeUseCase } from '../consume-link-code/consume-link-code.use-case';
import { HandleIncomingMessageUseCase } from './handle-incoming-message.use-case';

export class FakeObjectGenerator extends ObjectGenerator {
  readonly model = 'fake-model';
  readonly requests: GenerateObjectRequest<ZodTypeAny>[] = [];
  calls = 0;

  constructor(
    private readonly outputs: unknown[] = [],
    private readonly shouldFail = false,
  ) {
    super();
  }

  async generate<T extends ZodTypeAny>(request: GenerateObjectRequest<T>): Promise<GenerateObjectResult<T>> {
    this.calls += 1;
    this.requests.push(request);
    if (this.shouldFail) {
      throw new Error('ai generation failed');
    }
    return { output: this.outputs.shift() as z.infer<T> };
  }
}

export function fakeAiService(
  outputs: unknown[] = [],
  options: { configured?: boolean; shouldFail?: boolean } = {},
): { ai: AiService; generator: FakeObjectGenerator | null } {
  const configured = options.configured ?? true;
  const generator = configured ? new FakeObjectGenerator(outputs, options.shouldFail ?? false) : null;
  return { ai: new AiService(generator, new FakeLogger()), generator };
}

export function fakeAiQuota(allowed = true): AiQuota {
  const rateLimit = { hit: async () => ({ allowed, count: allowed ? 1 : 31 }) } as unknown as RateLimitService;
  return new AiQuota(rateLimit, new FakeLogger());
}

export class FakeWhatsappLedger extends WhatsappLedger {
  readonly recorded: { userId: string; movementId: string; movement: RecordableMovement }[] = [];
  readonly removeRequests: { userId: string; movementIds: string[] }[] = [];

  constructor(
    private readonly userCategories: WhatsappCategory[] = [],
    private readonly recordResult = true,
    private readonly removableMovementIds = new Set<string>(),
  ) {
    super();
  }

  async categories(_userId: string): Promise<WhatsappCategory[]> {
    return this.userCategories;
  }

  async record(userId: string, movementId: string, movement: RecordableMovement): Promise<boolean> {
    this.recorded.push({ userId, movementId, movement });
    return this.recordResult;
  }

  async remove(userId: string, movementIds: string[]): Promise<number> {
    this.removeRequests.push({ userId, movementIds });
    const removed = movementIds.filter((movementId) => this.removableMovementIds.delete(movementId));
    return removed.length;
  }
}

export class FakeWhatsappMessenger extends WhatsappMessenger {
  readonly sent: { phone: string; text: string }[] = [];
  readonly downloadedMediaIds: string[] = [];
  readonly media = new Map<string, WhatsappMedia>();

  async send(phone: string, text: string): Promise<void> {
    this.sent.push({ phone, text });
  }

  async downloadMedia(mediaId: string): Promise<WhatsappMedia | null> {
    this.downloadedMediaIds.push(mediaId);
    return this.media.get(mediaId) ?? null;
  }
}

export type HandleIncomingMessageSetupOptions = {
  categories?: WhatsappCategory[];
  aiOutputs?: unknown[];
  aiConfigured?: boolean;
  aiShouldFail?: boolean;
  aiQuotaAllows?: boolean;
  recordResult?: boolean;
  removableMovementIds?: string[];
};

export function setupHandleIncomingMessage(options: HandleIncomingMessageSetupOptions = {}) {
  const messages = new InMemoryWhatsappMessageRepository();
  const links = new InMemoryWhatsappLinkRepository();
  const linkCodes = new InMemoryWhatsappLinkCodeRepository();
  const ledger = new FakeWhatsappLedger(
    options.categories ?? [],
    options.recordResult ?? true,
    new Set(options.removableMovementIds ?? []),
  );
  const messenger = new FakeWhatsappMessenger();
  const { ai, generator } = fakeAiService(options.aiOutputs ?? [], {
    configured: options.aiConfigured ?? true,
    shouldFail: options.aiShouldFail ?? false,
  });
  const mediaInterpreter = new WhatsappMediaInterpreter(ai, fakeAiQuota(options.aiQuotaAllows ?? true));
  const consumeLinkCode = new ConsumeLinkCodeUseCase(linkCodes, links);
  const useCase = new HandleIncomingMessageUseCase(messages, links, ledger, messenger, ai, consumeLinkCode, mediaInterpreter);
  return { messages, links, linkCodes, ledger, messenger, generator, consumeLinkCode, useCase };
}
