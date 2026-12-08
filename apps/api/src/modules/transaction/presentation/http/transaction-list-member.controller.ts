import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { RemoveTransactionListMemberUseCase } from '../../application/use-cases/remove-transaction-list-member/remove-transaction-list-member.use-case';
import { UpdateTransactionListMemberRoleUseCase } from '../../application/use-cases/update-transaction-list-member-role/update-transaction-list-member-role.use-case';
import { type UpdateTransactionListMemberBody, updateTransactionListMemberSchema } from './schemas/transaction-list.schema';
import { rethrowAsTransactionListHttpError } from './transaction-http-errors';

@Controller('api/list/:id/members')
export class TransactionListMemberController {
  constructor(
    private readonly updateTransactionListMemberRole: UpdateTransactionListMemberRoleUseCase,
    private readonly removeTransactionListMember: RemoveTransactionListMemberUseCase,
  ) {}

  @Patch(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateRole(
    @CurrentUser() user: User,
    @Param('id') listId: string,
    @Param('userId') memberId: string,
    @Body(new UnprocessableEntitySchemaPipe(updateTransactionListMemberSchema, 'Invalid body')) body: UpdateTransactionListMemberBody,
  ): Promise<void> {
    await this.updateTransactionListMemberRole
      .execute({ userId: user.id, listId, memberId, role: body.role })
      .catch(rethrowAsTransactionListHttpError);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: User, @Param('id') listId: string, @Param('userId') memberId: string): Promise<void> {
    await this.removeTransactionListMember
      .execute({ userId: user.id, listId, memberId })
      .catch(rethrowAsTransactionListHttpError);
  }
}
