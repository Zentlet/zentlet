import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { AcceptInboxTransactionUseCase } from '../../application/use-cases/accept-inbox-transaction/accept-inbox-transaction.use-case';
import { CreateEmailInboxUseCase } from '../../application/use-cases/create-email-inbox/create-email-inbox.use-case';
import { DisconnectGmailUseCase } from '../../application/use-cases/disconnect-gmail/disconnect-gmail.use-case';
import { DismissInboxTransactionUseCase } from '../../application/use-cases/dismiss-inbox-transaction/dismiss-inbox-transaction.use-case';
import { GetInboxConnectionUseCase } from '../../application/use-cases/get-inbox-connection/get-inbox-connection.use-case';
import { ListPendingInboxTransactionsUseCase } from '../../application/use-cases/list-pending-inbox-transactions/list-pending-inbox-transactions.use-case';
import { RemoveInboxSenderUseCase } from '../../application/use-cases/remove-inbox-sender/remove-inbox-sender.use-case';
import { TrustInboxSenderUseCase } from '../../application/use-cases/trust-inbox-sender/trust-inbox-sender.use-case';
import { inboxHttpError } from './inbox.http-errors';
import {
  type AcceptedTransactionResponse,
  type InboxConnectionResponse,
  type InboxItemResponse,
  type InboxSenderResponse,
  toAcceptedTransactionResponse,
  toInboxConnectionResponse,
  toInboxItemResponse,
  toInboxSenderResponse,
} from './inbox.response';
import { acceptInboxTransactionSchema, type AcceptInboxTransactionBody } from './schemas/accept-inbox-transaction.schema';
import { trustInboxSenderSchema, type TrustInboxSenderBody } from './schemas/trust-inbox-sender.schema';

@Controller('api/inbox')
export class InboxController {
  constructor(
    private readonly listPendingInboxTransactions: ListPendingInboxTransactionsUseCase,
    private readonly getInboxConnection: GetInboxConnectionUseCase,
    private readonly createEmailInbox: CreateEmailInboxUseCase,
    private readonly trustInboxSender: TrustInboxSenderUseCase,
    private readonly removeInboxSender: RemoveInboxSenderUseCase,
    private readonly acceptInboxTransaction: AcceptInboxTransactionUseCase,
    private readonly dismissInboxTransaction: DismissInboxTransactionUseCase,
    private readonly disconnectGmail: DisconnectGmailUseCase,
  ) {}

  @Get()
  async listPending(@CurrentUser() user: User): Promise<InboxItemResponse[]> {
    const items = await this.listPendingInboxTransactions.execute(user.id);
    return items.map(toInboxItemResponse);
  }

  @Get('connection')
  async connection(@CurrentUser() user: User): Promise<InboxConnectionResponse> {
    const connection = await this.getInboxConnection.execute(user.id);
    return toInboxConnectionResponse(connection);
  }

  @Post('connection')
  @HttpCode(201)
  async connect(@CurrentUser() user: User): Promise<InboxConnectionResponse> {
    const result = await this.createEmailInbox.execute(user.id);
    if ('error' in result) {
      throw inboxHttpError(result.error);
    }
    const connection = await this.getInboxConnection.execute(user.id);
    return toInboxConnectionResponse(connection);
  }

  @Post('senders')
  @HttpCode(201)
  async trustSender(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(trustInboxSenderSchema, 'Invalid body')) body: TrustInboxSenderBody,
  ): Promise<InboxSenderResponse> {
    const result = await this.trustInboxSender.execute(user.id, body.address);
    if ('error' in result) {
      throw inboxHttpError(result.error);
    }
    return toInboxSenderResponse(result.sender);
  }

  @Delete('senders/:id')
  @HttpCode(204)
  async removeSender(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    const result = await this.removeInboxSender.execute(user.id, id);
    if ('error' in result) {
      throw inboxHttpError(result.error);
    }
  }

  @Post(':id/accept')
  @HttpCode(201)
  async accept(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body(new UnprocessableEntitySchemaPipe(acceptInboxTransactionSchema, 'Invalid body')) body: AcceptInboxTransactionBody,
  ): Promise<AcceptedTransactionResponse> {
    const result = await this.acceptInboxTransaction.execute(user.id, id, body);
    if ('error' in result) {
      throw inboxHttpError(result.error);
    }
    return toAcceptedTransactionResponse(result.transaction);
  }

  @Post(':id/dismiss')
  @HttpCode(204)
  async dismiss(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    const result = await this.dismissInboxTransaction.execute(user.id, id);
    if ('error' in result) {
      throw inboxHttpError(result.error);
    }
  }

  @Delete('gmail')
  async disconnect(@CurrentUser() user: User): Promise<InboxConnectionResponse> {
    await this.disconnectGmail.execute(user.id);
    const connection = await this.getInboxConnection.execute(user.id);
    return toInboxConnectionResponse(connection);
  }
}
