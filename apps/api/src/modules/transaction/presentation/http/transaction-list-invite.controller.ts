import { Body, Controller, Delete, Get, HttpCode, HttpException, HttpStatus, Param, Post, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';

import { RateLimitService } from '../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { EmailTransactionListInviteUseCase } from '../../application/use-cases/email-transaction-list-invite/email-transaction-list-invite.use-case';
import { InviteToTransactionListUseCase } from '../../application/use-cases/invite-to-transaction-list/invite-to-transaction-list.use-case';
import { ListTransactionListInvitesUseCase } from '../../application/use-cases/list-transaction-list-invites/list-transaction-list-invites.use-case';
import { RevokeTransactionListInviteUseCase } from '../../application/use-cases/revoke-transaction-list-invite/revoke-transaction-list-invite.use-case';
import {
  type CreateTransactionListInviteBody,
  createTransactionListInviteSchema,
  type EmailTransactionListInviteBody,
  emailTransactionListInviteSchema,
} from './schemas/transaction-list.schema';
import { rethrowAsTransactionListHttpError } from './transaction-http-errors';
import {
  type CreatedTransactionListInviteResponse,
  type TransactionListInviteResponse,
  toTransactionListInviteResponse,
} from './transaction-list.response';

const INVITE_EMAILS_PER_DAY = 20;
const DAY_IN_SECONDS = 24 * 60 * 60;

@Controller('api/list/:id/invites')
export class TransactionListInviteController {
  constructor(
    private readonly listTransactionListInvites: ListTransactionListInvitesUseCase,
    private readonly inviteToTransactionList: InviteToTransactionListUseCase,
    private readonly emailTransactionListInvite: EmailTransactionListInviteUseCase,
    private readonly revokeTransactionListInvite: RevokeTransactionListInviteUseCase,
    private readonly rateLimitService: RateLimitService,
  ) {}

  @Get()
  async list(@CurrentUser() user: User, @Param('id') listId: string): Promise<TransactionListInviteResponse[]> {
    const invites = await this.listTransactionListInvites
      .execute({ userId: user.id, listId })
      .catch(rethrowAsTransactionListHttpError);
    return invites.map(toTransactionListInviteResponse);
  }

  @Post()
  async create(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Body(new UnprocessableEntitySchemaPipe(createTransactionListInviteSchema, 'Invalid body')) body: CreateTransactionListInviteBody,
  ): Promise<CreatedTransactionListInviteResponse> {
    const { invite, token } = await this.inviteToTransactionList
      .execute({ userId: user.id, listId, role: body.role })
      .catch(rethrowAsTransactionListHttpError);
    return { ...toTransactionListInviteResponse(invite), token };
  }

  @Post('email')
  async email(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Body(new UnprocessableEntitySchemaPipe(emailTransactionListInviteSchema, 'Invalid body')) body: EmailTransactionListInviteBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionListInviteResponse> {
    const { allowed } = await this.rateLimitService.hit(
      `list-invite-email:${user.id}`,
      INVITE_EMAILS_PER_DAY,
      DAY_IN_SECONDS * 1000,
    );
    if (!allowed) {
      response.setHeader('Retry-After', String(DAY_IN_SECONDS));
      throw new HttpException({ message: 'Too many invite emails' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const invite = await this.emailTransactionListInvite
      .execute({
        userId: user.id,
        inviterName: user.name,
        listId,
        role: body.role,
        email: body.email,
        locale: body.locale,
      })
      .catch(rethrowAsTransactionListHttpError);
    return toTransactionListInviteResponse(invite);
  }

  @Delete(':inviteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(@CurrentUser() user: User, @Param('id') listId: string, @Param('inviteId') inviteId: string): Promise<void> {
    await this.revokeTransactionListInvite
      .execute({ userId: user.id, listId, inviteId })
      .catch(rethrowAsTransactionListHttpError);
  }
}
