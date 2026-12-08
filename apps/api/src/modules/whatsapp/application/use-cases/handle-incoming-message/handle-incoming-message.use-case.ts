import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

import appConfig from '../../../../../config/app/app.config';
import { RateLimitService } from '../../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { DEFAULT_CHAT_LANGUAGE, type ChatProfile } from '../../../domain/chat-profile';
import { generateMovementId } from '../../../domain/whatsapp-ledger/movement-id';
import { WhatsappLedger, type ReadyMovement, type WhatsappCategory } from '../../../domain/whatsapp-ledger/whatsapp-ledger';
import {
  CONVERSATION_TTL_MS,
  emptyConversation,
  emptyMovementDraft,
  type Conversation,
  type MovementDraft,
  type WhatsappLink,
} from '../../../domain/whatsapp-link/whatsapp-link';
import { WhatsappLinkRepository } from '../../../domain/whatsapp-link/whatsapp-link.repository';
import { WhatsappMessenger, type WhatsappMedia } from '../../../domain/whatsapp-messenger';
import { WhatsappMessageRepository } from '../../../domain/whatsapp-message/whatsapp-message.repository';
import type { WhatsappReply } from '../../../domain/whatsapp-reply';
import { parseEntry } from '../../entry-parsing/parse-entry';
import { serverTodayIsoDate } from '../../entry-parsing/server-calendar';
import {
  WhatsappMessageInterpreter,
  type Interpretation,
  type InterpretedPeriod,
} from '../../interpretation/whatsapp-message-interpreter';
import { createWhatsappReplies, type WhatsappReplies } from '../../replies/whatsapp-replies';
import { translatorFor } from '../../replies/whatsapp-texts';
import { parseChoice } from '../../rules/choice.rules';
import { parseCommand, type Command } from '../../rules/commands.rules';
import { withTurn } from '../../rules/conversation.rules';
import { firstDayOfMonth, isCalendarIsoDate } from '../../rules/iso-date.rules';
import {
  mergeKeepingOriginalDescription,
  missingField,
  sanitizeMovement,
  sanitizeMovements,
  splitReady,
  toReadyMovement,
} from '../../rules/movement-draft.rules';
import { quickAnswer } from '../../rules/quick-answer.rules';
import { ConsumeLinkCodeUseCase } from '../consume-link-code/consume-link-code.use-case';
import type { HandleIncomingMessageInput } from './handle-incoming-message.input';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MESSAGES_PER_MINUTE_PER_NUMBER = 20;
const LINK_ATTEMPTS_PER_HOUR_PER_NUMBER = 5;
const STRANGER_REPLIES_PER_DAY_PER_NUMBER = 3;
const MAX_CHAT_REPLY_LENGTH = 500;
const APP_HOME_PATH = '/admin';

const RECEIPT_ERROR_TEXTS = { limited: 'busy', not_receipt: 'notReceipt', failed: 'imageFailed' } as const;

export type HandleIncomingMessageOutcome = 'duplicate' | 'throttled' | 'linked' | 'stranger' | 'handled';

type ConversationContext = {
  userId: string;
  messageId: string;
  profile: ChatProfile;
  categories: WhatsappCategory[];
  replies: WhatsappReplies;
};

type Turn = {
  conversation: Conversation;
  replies: WhatsappReply[];
};

const say = (conversation: Conversation, ...replies: WhatsappReply[]): Turn => ({ conversation, replies });

function userTurnText(message: HandleIncomingMessageInput): string {
  if (message.kind === 'text') {
    return message.text;
  }
  if (message.kind === 'image') {
    return `[imagen] ${message.caption ?? ''}`;
  }
  return `[${message.kind}]`;
}

const validIsoDateOrNull = (value: string | undefined): string | null => (value && isCalendarIsoDate(value) ? value : null);

@Injectable()
export class HandleIncomingMessageUseCase {
  private readonly appHomeUrl: string;

  constructor(
    private readonly messages: WhatsappMessageRepository,
    private readonly links: WhatsappLinkRepository,
    private readonly ledger: WhatsappLedger,
    private readonly messenger: WhatsappMessenger,
    private readonly interpreter: WhatsappMessageInterpreter,
    private readonly consumeLinkCode: ConsumeLinkCodeUseCase,
    private readonly rateLimit: RateLimitService,
    @Inject(appConfig.KEY) app: Pick<ConfigType<typeof appConfig>, 'appUrl'>,
  ) {
    this.appHomeUrl = `${app.appUrl}${APP_HOME_PATH}`;
  }

  async execute(message: HandleIncomingMessageInput): Promise<HandleIncomingMessageOutcome> {
    const isFirstDelivery = await this.messages.markSeenIfFirstDelivery(message.id);
    if (!isFirstDelivery) {
      return 'duplicate';
    }

    const isWithinRate = await this.allow(`whatsapp:${message.phone}`, MESSAGES_PER_MINUTE_PER_NUMBER, MINUTE_MS);
    if (!isWithinRate) {
      return 'throttled';
    }

    await this.messenger.markRead(message.id);

    const command = message.kind === 'text' ? parseCommand(message.text) : null;
    if (command?.kind === 'link') {
      await this.link(message.phone, command.code);
      return 'linked';
    }

    const link = await this.links.findByPhone(message.phone);
    if (!link) {
      await this.greetStranger(message.phone);
      return 'stranger';
    }

    await this.converse(link, message, command);
    return 'handled';
  }

  private async allow(key: string, limit: number, windowMs: number): Promise<boolean> {
    const { allowed } = await this.rateLimit.hit(key, limit, windowMs);
    return allowed;
  }

  private async link(phone: string, code: string): Promise<void> {
    const translate = translatorFor(DEFAULT_CHAT_LANGUAGE);
    const canTryLinking = await this.allow(`whatsapp-link:${phone}`, LINK_ATTEMPTS_PER_HOUR_PER_NUMBER, HOUR_MS);
    if (!canTryLinking) {
      return this.messenger.send(phone, { kind: 'text', text: translate('linkLimited') });
    }

    const result = await this.consumeLinkCode.execute({ code, phone });
    if (result.status === 'invalid_or_expired') {
      return this.messenger.send(phone, { kind: 'text', text: translate('linkInvalid') });
    }

    const profile = await this.ledger.profile(result.userId);
    const text = translatorFor(profile.language)('linked', { name: profile.name });
    await this.messenger.send(phone, { kind: 'text', text });
  }

  private async greetStranger(phone: string): Promise<void> {
    const canReply = await this.allow(`whatsapp-stranger:${phone}`, STRANGER_REPLIES_PER_DAY_PER_NUMBER, DAY_MS);
    if (!canReply) {
      return;
    }

    const text = translatorFor(DEFAULT_CHAT_LANGUAGE)('notLinked', { url: this.appHomeUrl });
    await this.messenger.send(phone, { kind: 'text', text });
  }

  private async converse(link: WhatsappLink, message: HandleIncomingMessageInput, command: Command | null): Promise<void> {
    const [profile, categories] = await Promise.all([
      this.ledger.profile(link.userId),
      this.ledger.categoriesMostUsedFirst(link.userId),
    ]);
    const translate = translatorFor(profile.language);
    const context: ConversationContext = {
      userId: link.userId,
      messageId: message.id,
      profile,
      categories,
      replies: createWhatsappReplies(translate, profile, categories),
    };

    const previous = link.conversation ?? emptyConversation();
    let turn: Turn;
    try {
      turn = await this.respond(context, previous, message, command);
    } catch (error) {
      await this.messenger.send(message.phone, { kind: 'text', text: translate('failed') });
      throw error;
    }

    const isUnlinking = command?.kind === 'unlink';
    if (!isUnlinking) {
      await this.saveTranscript(link.userId, message, turn);
    }

    for (const reply of turn.replies) {
      await this.messenger.send(message.phone, reply);
    }
  }

  private async saveTranscript(userId: string, message: HandleIncomingMessageInput, turn: Turn): Promise<void> {
    const withUserTurn = withTurn(turn.conversation, 'user', userTurnText(message));
    const conversation = turn.replies.reduce((current, reply) => withTurn(current, 'bot', reply.text), withUserTurn);
    const expiresAt = new Date(Date.now() + CONVERSATION_TTL_MS);
    await this.links.saveConversation(userId, conversation, expiresAt);
  }

  private async respond(
    context: ConversationContext,
    conversation: Conversation,
    message: HandleIncomingMessageInput,
    command: Command | null,
  ): Promise<Turn> {
    switch (message.kind) {
      case 'text':
        if (command) {
          return this.runCommand(context, conversation, command);
        }
        return this.understand(context, conversation, message.text, null);
      case 'choice':
        return this.choose(context, conversation, message.choiceId);
      case 'audio': {
        const voiceNote = await this.messenger.downloadMedia(message.mediaId);
        if (!voiceNote) {
          return say(conversation, context.replies.text('audioFailed'));
        }
        return this.understand(context, conversation, null, voiceNote);
      }
      case 'image':
        return this.readReceipt(context, conversation, message.mediaId);
      case 'unsupported':
        return say(conversation, context.replies.text('unsupported'));
    }
  }

  private async runCommand(context: ConversationContext, conversation: Conversation, command: Command): Promise<Turn> {
    const { replies } = context;
    switch (command.kind) {
      case 'unlink':
        await this.links.unlink(context.userId);
        return say(emptyConversation(), replies.text('unlinked'));
      case 'cancel':
        return this.cancel(context, conversation);
      case 'undo':
        return this.undo(context, conversation, conversation.lastRecorded);
      case 'help':
      case 'link':
        return say(conversation, replies.text('help'));
    }
  }

  private cancel({ replies }: ConversationContext, conversation: Conversation): Turn {
    if (!conversation.drafts.length) {
      return say(conversation, replies.text('nothingPending'));
    }
    return say({ ...conversation, drafts: [] }, replies.text('cancelled'));
  }

  private async undo(context: ConversationContext, conversation: Conversation, movementIds: string[]): Promise<Turn> {
    if (movementIds.length === 0) {
      return say(conversation, context.replies.text('nothingToUndo'));
    }

    const removedCount = await this.ledger.removeReturningCount(context.userId, movementIds);
    if (removedCount === 0) {
      return say(conversation, context.replies.text('nothingToUndo'));
    }

    const lastRecorded = conversation.lastRecorded.filter((id) => !movementIds.includes(id));
    return say({ ...conversation, lastRecorded }, context.replies.text('undone', { count: removedCount }));
  }

  private async choose(context: ConversationContext, conversation: Conversation, choiceId: string): Promise<Turn> {
    const choice = parseChoice(choiceId);
    if (!choice) {
      return say(conversation, context.replies.text('notUnderstood'));
    }
    if (choice.kind === 'undo') {
      return this.undo(context, conversation, choice.movementIds);
    }
    if (choice.kind === 'cancel') {
      return this.cancel(context, conversation);
    }

    const [head, ...rest] = conversation.drafts;
    if (!head) {
      return say(conversation, context.replies.text('nothingPending'));
    }
    const answer = sanitizeMovement({ ...emptyMovementDraft(), categoryId: choice.categoryId }, context.categories);
    return this.advance(context, { ...conversation, drafts: [mergeKeepingOriginalDescription(head, answer), ...rest] });
  }

  private async understand(
    context: ConversationContext,
    conversation: Conversation,
    text: string | null,
    voiceNote: WhatsappMedia | null,
  ): Promise<Turn> {
    const [head, ...rest] = conversation.drafts;
    const missing = head ? missingField(head) : null;
    if (text !== null && head && missing) {
      const quick = quickAnswer(text, missing, context.categories, context.profile.language);
      if (quick) {
        return this.advance(context, { ...conversation, drafts: [mergeKeepingOriginalDescription(head, quick), ...rest] });
      }
    }

    const result = await this.interpreter.interpret(
      context.userId,
      {
        profile: context.profile,
        categories: context.categories,
        pending: head ?? null,
        history: conversation.history,
        text,
      },
      voiceNote,
    );

    if (result.status === 'interpreted') {
      return this.act(context, conversation, result.interpretation);
    }
    if (result.status === 'limited') {
      return say(conversation, context.replies.text('busy'));
    }
    if (text === null) {
      return say(conversation, context.replies.text('audioFailed'));
    }
    return this.understandWithoutAi(context, conversation, text);
  }

  private async understandWithoutAi(context: ConversationContext, conversation: Conversation, text: string): Promise<Turn> {
    const entry = parseEntry(text, context.categories, context.profile.language);
    if (entry.amount === null) {
      return say(conversation, context.replies.text('notUnderstood'));
    }
    const isServerToday = entry.transactionDate === serverTodayIsoDate();
    const movement = sanitizeMovement(
      {
        type: entry.type,
        amount: entry.amount,
        categoryId: entry.categoryId,
        description: entry.description || null,
        date: isServerToday ? null : entry.transactionDate,
      },
      context.categories,
    );
    return this.advance(context, { ...conversation, drafts: [movement] });
  }

  private async act(context: ConversationContext, conversation: Conversation, interpretation: Interpretation): Promise<Turn> {
    const { replies, categories } = context;
    switch (interpretation.intent) {
      case 'record': {
        const movements = sanitizeMovements(interpretation.movements, categories);
        if (!movements.length) {
          return say(conversation, replies.text('notUnderstood'));
        }
        return this.advance(context, { ...conversation, drafts: movements });
      }
      case 'answer': {
        const [head, ...rest] = conversation.drafts;
        const patch = sanitizeMovement(interpretation.movements[0] ?? emptyMovementDraft(), categories);
        if (head) {
          return this.advance(context, { ...conversation, drafts: [mergeKeepingOriginalDescription(head, patch), ...rest] });
        }
        if (patch.amount === null) {
          return say(conversation, replies.text('nothingPending'));
        }
        return this.advance(context, { ...conversation, drafts: [patch] });
      }
      case 'summary':
        return this.summarize(context, conversation, interpretation.period);
      case 'chat': {
        const chatReply = interpretation.reply?.trim().slice(0, MAX_CHAT_REPLY_LENGTH);
        return say(conversation, chatReply ? { kind: 'text', text: chatReply } : replies.text('help'));
      }
      case 'cancel':
      case 'undo':
      case 'help':
        return this.runCommand(context, conversation, { kind: interpretation.intent });
    }
  }

  private async readReceipt(context: ConversationContext, conversation: Conversation, mediaId: string): Promise<Turn> {
    const { replies, userId, categories, profile } = context;
    const image = await this.messenger.downloadMedia(mediaId);
    if (!image) {
      return say(conversation, replies.text('imageFailed'));
    }

    const reading = await this.interpreter.readReceipt(userId, image, categories, profile.today);
    if (reading.status !== 'read') {
      return say(conversation, replies.text(RECEIPT_ERROR_TEXTS[reading.status]));
    }

    const movement = sanitizeMovement(reading.movement, categories);
    if (movement.amount === null) {
      return say(conversation, replies.text('notReceipt'));
    }
    return this.advance(context, { ...conversation, drafts: [movement] });
  }

  private async summarize(context: ConversationContext, conversation: Conversation, period: InterpretedPeriod | null): Promise<Turn> {
    const { profile, userId, replies } = context;
    const to = validIsoDateOrNull(period?.to) ?? profile.today;
    const from = validIsoDateOrNull(period?.from) ?? firstDayOfMonth(profile.today);

    const isInOrder = from <= to;
    const start = isInOrder ? from : to;
    const end = isInOrder ? to : from;

    const summary = await this.ledger.summarize(userId, { from: start, to: end });
    return say(conversation, replies.summary(summary, start, end));
  }

  private async advance(context: ConversationContext, conversation: Conversation): Promise<Turn> {
    const { ready, pending } = splitReady(conversation.drafts);
    const replies: WhatsappReply[] = [];
    const recorded: ReadyMovement[] = [];
    const recordedIds: string[] = [];
    const rejected: MovementDraft[] = [];

    for (const [positionInMessage, draft] of ready.entries()) {
      const movement = toReadyMovement(draft, context.profile.today, context.categories);
      const movementId = generateMovementId(context.messageId, positionInMessage);
      const isRecorded = await this.ledger.recordReturningFalseWhenRejected(context.userId, movementId, movement);
      if (isRecorded) {
        recorded.push(movement);
        recordedIds.push(movementId);
      } else {
        rejected.push({ ...draft, categoryId: null });
      }
    }

    if (recorded.length) {
      replies.push(context.replies.recorded(recorded, recordedIds));
    }

    const stillPending = [...rejected, ...pending];
    const [head] = stillPending;
    if (head) {
      replies.push(this.askForMissing(context, head));
    }

    return {
      conversation: {
        ...conversation,
        drafts: stillPending,
        lastRecorded: recordedIds.length ? recordedIds : conversation.lastRecorded,
      },
      replies,
    };
  }

  private askForMissing({ replies }: ConversationContext, draft: MovementDraft): WhatsappReply {
    const isMissingAmount = missingField(draft) === 'amount';
    return isMissingAmount ? replies.askAmount(draft) : replies.askCategory(draft);
  }
}
