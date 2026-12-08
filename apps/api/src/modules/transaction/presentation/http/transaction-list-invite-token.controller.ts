import { Controller, Get, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';

import type { User } from '../../../user/domain/user';
import { AcceptTransactionListInviteUseCase } from '../../application/use-cases/accept-transaction-list-invite/accept-transaction-list-invite.use-case';
import type { AcceptTransactionListInviteOutput } from '../../application/use-cases/accept-transaction-list-invite/accept-transaction-list-invite.output';
import { PreviewTransactionListInviteUseCase } from '../../application/use-cases/preview-transaction-list-invite/preview-transaction-list-invite.use-case';
import { TransactionListInviteInvalidError } from '../../domain/transaction-list.errors';
import { transactionListInviteTokenSchema } from './schemas/transaction-list.schema';
import { rethrowAsTransactionListHttpError } from './transaction-http-errors';
import { type TransactionListInvitePreviewResponse, toTransactionListInvitePreviewResponse } from './transaction-list.response';

const PENDING_INVITE_COOKIE = 'list_invite';

function validTokenOrThrow(token: string): string {
  const parsed = transactionListInviteTokenSchema.safeParse(token);
  if (!parsed.success) {
    rethrowAsTransactionListHttpError(new TransactionListInviteInvalidError());
  }
  return parsed.data;
}

@Controller('api/list-invite')
export class TransactionListInviteTokenController {
  constructor(
    private readonly previewTransactionListInvite: PreviewTransactionListInviteUseCase,
    private readonly acceptTransactionListInvite: AcceptTransactionListInviteUseCase,
  ) {}

  @Get(':token')
  async preview(
    @CurrentUser() user: User,
    @Param('token') token: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionListInvitePreviewResponse> {
    response.clearCookie(PENDING_INVITE_COOKIE, { path: '/' });
    const { invite, isMember } = await this.previewTransactionListInvite
      .execute({ userId: user.id, token: validTokenOrThrow(token) })
      .catch(rethrowAsTransactionListHttpError);
    return toTransactionListInvitePreviewResponse(invite, isMember);
  }

  @Post(':token')
  @HttpCode(HttpStatus.OK)
  accept(@CurrentUser() user: User, @Param('token') token: string): Promise<AcceptTransactionListInviteOutput> {
    return this.acceptTransactionListInvite
      .execute({ userId: user.id, token: validTokenOrThrow(token) })
      .catch(rethrowAsTransactionListHttpError);
  }
}
