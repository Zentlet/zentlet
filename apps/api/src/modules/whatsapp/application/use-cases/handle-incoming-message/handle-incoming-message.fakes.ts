import type { ZodTypeAny, z } from 'zod';

import { AiQuota } from '../../../../../shared/infrastructure/ai/ai-quota';
import { AiService } from '../../../../../shared/infrastructure/ai/ai.service';
import { ObjectGenerator, type GenerateObjectRequest, type GenerateObjectResult } from '../../../../../shared/infrastructure/ai/object-generator';
import { FakeLogger } from '../../../../../shared/infrastructure/logger/fake-logger';
import type { RateLimitResult, RateLimitService } from '../../../../../shared/infrastructure/rate-limit/rate-limit.service';
import type { ChatProfile } from '../../../domain/chat-profile';
import {
  WhatsappLedger,
  type LedgerSummary,
  type ReadyMovement,
  type SummaryPeriod,
  type WhatsappCategory,
} from '../../../domain/whatsapp-ledger/whatsapp-ledger';
import type { Conversation } from '../../../domain/whatsapp-link/whatsapp-link';
import { WhatsappMessenger, type WhatsappMedia } from '../../../domain/whatsapp-messenger';
import type { WhatsappReply } from '../../../domain/whatsapp-reply';
import { hashLinkCode, LINK_CODE_TTL_MS } from '../../../domain/whatsapp-link-code/whatsapp-link-code';
import { InMemoryWhatsappLinkCodeRepository } from '../../../infrastructure/whatsapp-link-code/in-memory-whatsapp-link-code.repository';
import { InMemoryWhatsappLinkRepository } from '../../../infrastructure/whatsapp-link/in-memory-whatsapp-link.repository';
import { InMemoryWhatsappMessageRepository } from '../../../infrastructure/whatsapp-message/in-memory-whatsapp-message.repository';
import { WhatsappMessageInterpreter } from '../../interpretation/whatsapp-message-interpreter';
import { ConsumeLinkCodeUseCase } from '../consume-link-code/consume-link-code.use-case';
import { HandleIncomingMessageUseCase } from './handle-incoming-message.use-case';

export const USER = 'user-1';
export const PHONE = '51987654321';
export const TODAY = '2026-10-15';
export const APP_URL = 'https://zentlet.app';
export const VALID_LINK_CODE = 'K7P2-9QXM';

export const CATEGORIES: WhatsappCategory[] = [
  { id: 'food', name: 'Comida' },
  { id: 'transport', name: 'Transporte' },
];

export const SPANISH_PROFILE: ChatProfile = { name: 'Ana', language: 'es', currencySymbol: 'S/', today: TODAY };

export class FakeObjectGenerator extends ObjectGenerator {
  readonly model = 'fake-model';
  readonly requests: GenerateObjectRequest<ZodTypeAny>[] = [];

  constructor(
    private readonly outputs: unknown[] = [],
    private readonly shouldFail = false,
  ) {
    super();
  }

  get calls(): number {
    return this.requests.length;
  }

  async generate<T extends ZodTypeAny>(request: GenerateObjectRequest<T>): Promise<GenerateObjectResult<T>> {
    this.requests.push(request);
    const output = this.outputs.shift();
    if (this.shouldFail || output === undefined) {
      throw new Error('ai generation failed');
    }
    return { output: output as z.infer<T> };
  }
}

export class FakeRateLimit {
  readonly hits: { key: string; limit: number; windowMs: number }[] = [];
  private readonly counts = new Map<string, number>();
  private readonly exhaustedKeyPrefixes: string[] = [];

  exhaust(keyPrefix: string): void {
    this.exhaustedKeyPrefixes.push(keyPrefix);
  }

  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    this.hits.push({ key, limit, windowMs });
    const count = this.exhaustedKeyPrefixes.some((prefix) => key.startsWith(prefix)) ? limit + 1 : (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return { allowed: count <= limit, count };
  }

  asService(): RateLimitService {
    return this as unknown as RateLimitService;
  }
}

export function fakeAiService(outputs: unknown[] = [], options: { configured?: boolean; shouldFail?: boolean } = {}) {
  const configured = options.configured ?? true;
  const generator = configured ? new FakeObjectGenerator(outputs, options.shouldFail ?? false) : null;
  return { ai: new AiService(generator, new FakeLogger()), generator };
}

export class FakeWhatsappLedger extends WhatsappLedger {
  readonly recorded: { userId: string; movementId: string; movement: ReadyMovement }[] = [];
  readonly removeRequests: { userId: string; movementIds: string[] }[] = [];
  readonly summarizeRequests: { userId: string; period: SummaryPeriod }[] = [];
  profileValue: ChatProfile = SPANISH_PROFILE;
  categoriesValue: WhatsappCategory[] = CATEGORIES;
  recordOutcome: 'recorded' | 'rejected' | Error = 'recorded';
  removableMovementIds: Set<string> | null = null;
  summaryValue: LedgerSummary = {
    count: 3,
    expenseTotal: 120,
    incomeTotal: 1500,
    byCategory: { food: { expense: 80, income: 0 }, transport: { expense: 40, income: 0 } },
  };

  async profile(_userId: string): Promise<ChatProfile> {
    return this.profileValue;
  }

  async categoriesMostUsedFirst(_userId: string): Promise<WhatsappCategory[]> {
    return this.categoriesValue;
  }

  async recordReturningFalseWhenRejected(userId: string, movementId: string, movement: ReadyMovement): Promise<boolean> {
    if (this.recordOutcome instanceof Error) {
      throw this.recordOutcome;
    }
    this.recorded.push({ userId, movementId, movement });
    return this.recordOutcome === 'recorded';
  }

  async removeReturningCount(userId: string, movementIds: string[]): Promise<number> {
    this.removeRequests.push({ userId, movementIds });
    const removable = this.removableMovementIds;
    if (!removable) {
      return movementIds.length;
    }
    return movementIds.filter((movementId) => removable.delete(movementId)).length;
  }

  async summarize(userId: string, period: SummaryPeriod): Promise<LedgerSummary> {
    this.summarizeRequests.push({ userId, period });
    return this.summaryValue;
  }
}

export class FakeWhatsappMessenger extends WhatsappMessenger {
  readonly sentTo: { phone: string; reply: WhatsappReply }[] = [];
  readonly readMessageIds: string[] = [];
  readonly downloadedMediaIds: string[] = [];
  readonly media = new Map<string, WhatsappMedia>();

  get sent(): WhatsappReply[] {
    return this.sentTo.map(({ reply }) => reply);
  }

  async send(phone: string, reply: WhatsappReply): Promise<void> {
    this.sentTo.push({ phone, reply });
  }

  async markRead(messageId: string): Promise<void> {
    this.readMessageIds.push(messageId);
  }

  async downloadMedia(mediaId: string): Promise<WhatsappMedia | null> {
    this.downloadedMediaIds.push(mediaId);
    return this.media.get(mediaId) ?? null;
  }
}

export class RecordingWhatsappLinkRepository extends InMemoryWhatsappLinkRepository {
  readonly savedConversations: { userId: string; conversation: Conversation; expiresAt: Date }[] = [];

  async saveConversation(userId: string, conversation: Conversation, expiresAt: Date): Promise<void> {
    this.savedConversations.push({ userId, conversation, expiresAt });
    await super.saveConversation(userId, conversation, expiresAt);
  }

  async conversationOf(userId: string): Promise<Conversation | null> {
    return (await this.findByUserId(userId))?.conversation ?? null;
  }
}

export type HandleIncomingMessageSetupOptions = {
  linked?: boolean;
  conversation?: Conversation;
  aiOutputs?: unknown[];
  aiConfigured?: boolean;
  aiShouldFail?: boolean;
};

export async function setupHandleIncomingMessage(options: HandleIncomingMessageSetupOptions = {}) {
  const messages = new InMemoryWhatsappMessageRepository();
  const links = new RecordingWhatsappLinkRepository();
  const linkCodes = new InMemoryWhatsappLinkCodeRepository();
  const ledger = new FakeWhatsappLedger();
  const messenger = new FakeWhatsappMessenger();
  const rateLimit = new FakeRateLimit();
  const { ai, generator } = fakeAiService(options.aiOutputs ?? [], {
    configured: options.aiConfigured ?? true,
    shouldFail: options.aiShouldFail ?? false,
  });
  const interpreter = new WhatsappMessageInterpreter(ai, new AiQuota(rateLimit.asService(), new FakeLogger()));
  const consumeLinkCode = new ConsumeLinkCodeUseCase(linkCodes, links);
  const useCase = new HandleIncomingMessageUseCase(
    messages,
    links,
    ledger,
    messenger,
    interpreter,
    consumeLinkCode,
    rateLimit.asService(),
    { appUrl: APP_URL },
  );

  await linkCodes.saveReplacingUserCode(USER, hashLinkCode(VALID_LINK_CODE), new Date(Date.now() + LINK_CODE_TTL_MS));
  if (options.linked ?? true) {
    await links.linkReplacingPrevious(USER, PHONE);
  }
  if (options.conversation) {
    await links.saveConversation(USER, options.conversation, new Date(Date.now() + 60_000));
    links.savedConversations.length = 0;
  }

  return { messages, links, linkCodes, ledger, messenger, rateLimit, generator, useCase };
}
