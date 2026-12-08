import { Injectable } from '@nestjs/common';

import { AiService } from '../../../../../shared/infrastructure/ai/ai.service';
import { generateMovementId } from '../../../domain/whatsapp-ledger/movement-id';
import { WhatsappLedger, type RecordableMovement, type WhatsappCategory } from '../../../domain/whatsapp-ledger/whatsapp-ledger';
import {
  CONVERSATION_TTL_MS,
  emptyConversation,
  emptyPendingMovement,
  type Conversation,
  type PendingMovement,
  type WhatsappLink,
} from '../../../domain/whatsapp-link/whatsapp-link';
import { WhatsappLinkRepository } from '../../../domain/whatsapp-link/whatsapp-link.repository';
import { WhatsappMessenger } from '../../../domain/whatsapp-messenger';
import { WhatsappMessageRepository } from '../../../domain/whatsapp-message/whatsapp-message.repository';
import { buildInterpretationPrompt } from '../../interpretation/whatsapp-interpretation.prompt';
import { whatsappInterpretationSchema, type WhatsappInterpretation } from '../../interpretation/whatsapp-interpretation.schema';
import { WhatsappMediaInterpreter } from '../../interpretation/whatsapp-media-interpreter';
import { parseChoice } from '../../rules/choice.rules';
import { isUnlinkCommand, parseLinkCommand } from '../../rules/commands.rules';
import { matchCategoryByName, resolveCategoryId } from '../../rules/category-resolution.rules';
import { mergeMovement, missingField, parseAmount, sanitizeMovement, toRecordableMovement } from '../../rules/movement-draft.rules';
import { ConsumeLinkCodeUseCase } from '../consume-link-code/consume-link-code.use-case';
import type {
  HandleIncomingMessageInput,
  IncomingAudioMessage,
  IncomingChoiceMessage,
  IncomingImageMessage,
  IncomingMessageEnvelope,
  IncomingTextMessage,
} from './handle-incoming-message.input';

const AI_OPERATION = 'whatsapp.interpret_message';
const AI_TIMEOUT_MS = 20_000;
const NO_TEXT_TO_MATCH_CATEGORIES = '';

const REPLIES = {
  notLinked: 'This number is not linked to any account yet. Open the app and generate a linking code.',
  invalidCode: 'That linking code is invalid or has expired. Generate a new one from the app.',
  linked: 'Your WhatsApp is now linked to your account.',
  unlinked: 'Your WhatsApp has been unlinked from your account.',
  askAmount: 'How much was it?',
  noCategories: "You don't have any categories yet. Create one in the app first.",
  askCategory: (categories: WhatsappCategory[]) => `Which category? ${categories.map((category) => category.name).join(', ')}`,
  recorded: (movement: RecordableMovement) => `Got it, ${movement.type} of ${movement.amount} recorded.`,
  recordFailed: "I couldn't record that, please try again.",
  notUnderstood: 'I didn\'t understand that. Please include an amount, like "lunch 25".',
  unsupported: 'For now I understand text, voice notes and receipt photos.',
  audioFailed: "I couldn't listen to the audio. Could you type it?",
  imageFailed: "I couldn't read the image. Could you type the amount and what it was?",
  notReceipt: "I couldn't find a payment in that image. Could you type the amount and what it was?",
  busy: "I'm getting a lot of messages. Try again in a minute.",
  nothingPending: 'Nothing pending. Send me an expense, for example: *lunch 25*',
  cancelled: "Ok, I didn't log it.",
  nothingToUndo: "There's nothing recent to undo.",
  undone: (count: number) => (count === 1 ? '↩️ Done, deleted the entry.' : `↩️ Done, deleted ${count} entries.`),
} as const;

export type HandleIncomingMessageOutcome =
  | 'duplicate'
  | 'linked'
  | 'invalid_link_code'
  | 'unlinked'
  | 'not_linked'
  | 'recorded'
  | 'pending'
  | 'chat'
  | 'not_understood'
  | 'record_failed'
  | 'audio_failed'
  | 'image_failed'
  | 'not_receipt'
  | 'busy'
  | 'cancelled'
  | 'nothing_pending'
  | 'undone'
  | 'nothing_to_undo'
  | 'unsupported';

type ConversationState = {
  conversation: Conversation;
  hasPendingDraft: boolean;
  pending: PendingMovement;
  categories: WhatsappCategory[];
};

@Injectable()
export class HandleIncomingMessageUseCase {
  constructor(
    private readonly messages: WhatsappMessageRepository,
    private readonly links: WhatsappLinkRepository,
    private readonly ledger: WhatsappLedger,
    private readonly messenger: WhatsappMessenger,
    private readonly ai: AiService,
    private readonly consumeLinkCode: ConsumeLinkCodeUseCase,
    private readonly mediaInterpreter: WhatsappMediaInterpreter,
  ) {}

  async execute(input: HandleIncomingMessageInput): Promise<HandleIncomingMessageOutcome> {
    const isFirstDelivery = await this.messages.markSeen(input.id);
    if (!isFirstDelivery) {
      return 'duplicate';
    }

    const linkCode = input.kind === 'text' ? parseLinkCommand(input.text) : null;
    if (linkCode) {
      return this.handleLinkCommand(input.phone, linkCode);
    }

    const link = await this.links.findByPhone(input.phone);
    if (!link) {
      await this.messenger.send(input.phone, REPLIES.notLinked);
      return 'not_linked';
    }

    if (input.kind === 'text' && isUnlinkCommand(input.text)) {
      await this.links.unlink(link.userId);
      await this.messenger.send(input.phone, REPLIES.unlinked);
      return 'unlinked';
    }

    return this.respond(link, input);
  }

  private respond(link: WhatsappLink, input: HandleIncomingMessageInput): Promise<HandleIncomingMessageOutcome> {
    switch (input.kind) {
      case 'text':
        return this.converse(link, input);
      case 'audio':
        return this.listenToVoiceNote(link, input);
      case 'image':
        return this.readReceipt(link, input);
      case 'choice':
        return this.choose(link, input);
      case 'unsupported':
        return this.reply(input.phone, REPLIES.unsupported, 'unsupported');
    }
  }

  private async reply(
    phone: string,
    text: string,
    outcome: HandleIncomingMessageOutcome,
  ): Promise<HandleIncomingMessageOutcome> {
    await this.messenger.send(phone, text);
    return outcome;
  }

  private async handleLinkCommand(phone: string, code: string): Promise<HandleIncomingMessageOutcome> {
    const result = await this.consumeLinkCode.execute({ code, phone });
    if (result.status === 'invalid_or_expired') {
      await this.messenger.send(phone, REPLIES.invalidCode);
      return 'invalid_link_code';
    }

    await this.messenger.send(phone, REPLIES.linked);
    return 'linked';
  }

  private async loadConversationState(link: WhatsappLink): Promise<ConversationState> {
    const conversation = link.conversation ?? emptyConversation();
    const categories = await this.ledger.categories(link.userId);
    return {
      conversation,
      hasPendingDraft: conversation.pending !== null,
      pending: conversation.pending ?? emptyPendingMovement(),
      categories,
    };
  }

  private async converse(link: WhatsappLink, input: IncomingTextMessage): Promise<HandleIncomingMessageOutcome> {
    const state = await this.loadConversationState(link);

    const interpreted = await this.interpret(input.text, state.pending, state.hasPendingDraft, state.categories);
    if (interpreted === 'not_understood') {
      return this.reply(input.phone, REPLIES.notUnderstood, 'not_understood');
    }

    return this.actOnInterpretation(link, input, state, interpreted, input.text);
  }

  private async listenToVoiceNote(link: WhatsappLink, input: IncomingAudioMessage): Promise<HandleIncomingMessageOutcome> {
    const voiceNote = await this.messenger.downloadMedia(input.mediaId);
    if (!voiceNote) {
      return this.reply(input.phone, REPLIES.audioFailed, 'audio_failed');
    }

    const state = await this.loadConversationState(link);
    const result = await this.mediaInterpreter.interpretVoiceNote({
      userId: link.userId,
      voiceNote,
      pending: state.pending,
      categories: state.categories,
    });
    if (result.status === 'limited') {
      return this.reply(input.phone, REPLIES.busy, 'busy');
    }
    if (result.status === 'failed') {
      return this.reply(input.phone, REPLIES.audioFailed, 'audio_failed');
    }

    return this.actOnInterpretation(link, input, state, result.interpretation, NO_TEXT_TO_MATCH_CATEGORIES);
  }

  private async readReceipt(link: WhatsappLink, input: IncomingImageMessage): Promise<HandleIncomingMessageOutcome> {
    const image = await this.messenger.downloadMedia(input.mediaId);
    if (!image) {
      return this.reply(input.phone, REPLIES.imageFailed, 'image_failed');
    }

    const state = await this.loadConversationState(link);
    const reading = await this.mediaInterpreter.readReceipt({ userId: link.userId, image, categories: state.categories });
    switch (reading.status) {
      case 'limited':
        return this.reply(input.phone, REPLIES.busy, 'busy');
      case 'failed':
        return this.reply(input.phone, REPLIES.imageFailed, 'image_failed');
      case 'not_receipt':
        return this.reply(input.phone, REPLIES.notReceipt, 'not_receipt');
      case 'read':
        break;
    }

    const movement = sanitizeMovement(reading.movement, state.categories);
    if (movement.amount === null) {
      return this.reply(input.phone, REPLIES.notReceipt, 'not_receipt');
    }

    return this.advance(link, input, state.conversation, movement, state.categories);
  }

  private async choose(link: WhatsappLink, input: IncomingChoiceMessage): Promise<HandleIncomingMessageOutcome> {
    const choice = parseChoice(input.choiceId);
    if (!choice) {
      return this.reply(input.phone, REPLIES.notUnderstood, 'not_understood');
    }

    const conversation = link.conversation ?? emptyConversation();
    switch (choice.kind) {
      case 'undo':
        return this.undo(link, input.phone, conversation, choice.movementIds);
      case 'cancel':
        return this.cancel(link, input.phone, conversation);
      case 'category':
        return this.chooseCategory(link, input, choice.categoryId);
    }
  }

  private async chooseCategory(
    link: WhatsappLink,
    input: IncomingChoiceMessage,
    chosenCategoryId: string,
  ): Promise<HandleIncomingMessageOutcome> {
    const state = await this.loadConversationState(link);
    if (!state.hasPendingDraft) {
      return this.reply(input.phone, REPLIES.nothingPending, 'nothing_pending');
    }

    const answer = sanitizeMovement({ ...emptyPendingMovement(), categoryId: chosenCategoryId }, state.categories);
    const merged = mergeMovement(state.pending, answer);
    return this.advance(link, input, state.conversation, merged, state.categories);
  }

  private async cancel(link: WhatsappLink, phone: string, conversation: Conversation): Promise<HandleIncomingMessageOutcome> {
    if (conversation.pending === null) {
      return this.reply(phone, REPLIES.nothingPending, 'nothing_pending');
    }

    await this.links.saveConversation(link.userId, { ...conversation, pending: null }, this.conversationExpiry());
    return this.reply(phone, REPLIES.cancelled, 'cancelled');
  }

  private async undo(
    link: WhatsappLink,
    phone: string,
    conversation: Conversation,
    movementIds: string[],
  ): Promise<HandleIncomingMessageOutcome> {
    const removedCount = await this.ledger.remove(link.userId, movementIds);
    if (removedCount === 0) {
      return this.reply(phone, REPLIES.nothingToUndo, 'nothing_to_undo');
    }

    const lastRecordedWasUndone = conversation.lastRecordedId !== null && movementIds.includes(conversation.lastRecordedId);
    if (lastRecordedWasUndone) {
      await this.links.saveConversation(link.userId, { ...conversation, lastRecordedId: null }, this.conversationExpiry());
    }
    return this.reply(phone, REPLIES.undone(removedCount), 'undone');
  }

  private async actOnInterpretation(
    link: WhatsappLink,
    input: IncomingMessageEnvelope,
    state: ConversationState,
    interpreted: WhatsappInterpretation,
    textToMatchCategories: string,
  ): Promise<HandleIncomingMessageOutcome> {
    if (interpreted.intent === 'chat') {
      return this.reply(input.phone, interpreted.reply ?? REPLIES.notUnderstood, 'chat');
    }

    const categoryId = resolveCategoryId(textToMatchCategories, interpreted.categoryId, state.categories);
    const merged = mergeMovement(state.pending, {
      type: interpreted.type,
      amount: interpreted.amount,
      categoryId,
      description: interpreted.description,
    });

    return this.advance(link, input, state.conversation, merged, state.categories);
  }

  private async advance(
    link: WhatsappLink,
    input: IncomingMessageEnvelope,
    conversation: Conversation,
    movement: PendingMovement,
    categories: WhatsappCategory[],
  ): Promise<HandleIncomingMessageOutcome> {
    const recordable = toRecordableMovement(movement, categories);
    if (recordable) {
      return this.record(link, input, conversation, recordable);
    }

    await this.links.saveConversation(link.userId, { ...conversation, pending: movement }, this.conversationExpiry());
    const missing = missingField(movement);
    return this.reply(input.phone, missing === 'amount' ? REPLIES.askAmount : this.askCategoryReply(categories), 'pending');
  }

  private askCategoryReply(categories: WhatsappCategory[]): string {
    return categories.length ? REPLIES.askCategory(categories) : REPLIES.noCategories;
  }

  private async record(
    link: WhatsappLink,
    input: IncomingMessageEnvelope,
    conversation: Conversation,
    recordable: RecordableMovement,
  ): Promise<HandleIncomingMessageOutcome> {
    const movementId = generateMovementId(input.id);
    const recorded = await this.ledger.record(link.userId, movementId, recordable);

    const nextConversation: Conversation = {
      pending: recorded ? null : { ...recordable },
      lastRecordedId: recorded ? movementId : conversation.lastRecordedId,
      history: conversation.history,
    };
    await this.links.saveConversation(link.userId, nextConversation, this.conversationExpiry());
    await this.messenger.send(input.phone, recorded ? REPLIES.recorded(recordable) : REPLIES.recordFailed);
    return recorded ? 'recorded' : 'record_failed';
  }

  private conversationExpiry(): Date {
    return new Date(Date.now() + CONVERSATION_TTL_MS);
  }

  private async interpret(
    text: string,
    pending: PendingMovement,
    hasPendingDraft: boolean,
    categories: WhatsappCategory[],
  ): Promise<WhatsappInterpretation | 'not_understood'> {
    if (hasPendingDraft) {
      const missing = missingField(pending);
      if (missing === 'amount') {
        const amount = parseAmount(text);
        if (amount !== null) {
          return { intent: 'record', type: null, amount, categoryId: null, description: null, reply: null };
        }
      }
      if (missing === 'category') {
        const categoryId = matchCategoryByName(text, categories);
        if (categoryId) {
          return { intent: 'record', type: null, amount: null, categoryId, description: null, reply: null };
        }
      }
    }

    const aiInterpretation = await this.attemptAiInterpretation(text, pending, categories);
    if (aiInterpretation) {
      return aiInterpretation;
    }

    const amount = parseAmount(text);
    const categoryId = matchCategoryByName(text, categories);
    if (amount === null && categoryId === null) {
      return 'not_understood';
    }
    return { intent: 'record', type: null, amount, categoryId, description: null, reply: null };
  }

  private async attemptAiInterpretation(
    text: string,
    pending: PendingMovement,
    categories: WhatsappCategory[],
  ): Promise<WhatsappInterpretation | null> {
    if (!this.ai.isConfigured()) {
      return null;
    }

    try {
      return await this.ai.generateObject({
        operation: AI_OPERATION,
        prompt: buildInterpretationPrompt({ text, pending, categories }),
        schema: whatsappInterpretationSchema,
        timeoutMs: AI_TIMEOUT_MS,
      });
    } catch {
      return null;
    }
  }
}
