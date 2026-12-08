import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';

import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { fromISODate } from '../../application/rules/period.rules';
import { CreateBudgetUseCase } from '../../application/use-cases/create-budget/create-budget.use-case';
import { DeleteBudgetUseCase } from '../../application/use-cases/delete-budget/delete-budget.use-case';
import { GetBudgetUseCase } from '../../application/use-cases/get-budget/get-budget.use-case';
import { ListBudgetsUseCase } from '../../application/use-cases/list-budgets/list-budgets.use-case';
import { ReplaceBudgetAlertsUseCase } from '../../application/use-cases/replace-budget-alerts/replace-budget-alerts.use-case';
import { SetBudgetLimitUseCase } from '../../application/use-cases/set-budget-limit/set-budget-limit.use-case';
import { INVALID_PERIOD_START_MESSAGE, rethrowAsBudgetHttpError } from './budget-http-errors';
import { type BudgetAlertResponse, type BudgetResponse, toBudgetAlertResponse, toBudgetResponse } from './budget.response';
import { type BudgetAlertsBody, budgetAlertsSchema } from './schemas/budget-alerts.schema';
import { isoDateField } from './schemas/budget-fields.schema';
import { type BudgetLimitBody, budgetLimitSchema } from './schemas/budget-limit.schema';
import { type CreateBudgetBody, createBudgetSchema } from './schemas/create-budget.schema';

@Controller('api/budget')
export class BudgetController {
  constructor(
    private readonly listBudgets: ListBudgetsUseCase,
    private readonly createBudget: CreateBudgetUseCase,
    private readonly deleteBudget: DeleteBudgetUseCase,
    private readonly getBudget: GetBudgetUseCase,
    private readonly replaceBudgetAlerts: ReplaceBudgetAlertsUseCase,
    private readonly setBudgetLimit: SetBudgetLimitUseCase,
  ) {}

  @Get()
  async list(@CurrentUser() user: User): Promise<BudgetResponse[]> {
    const { budgets } = await this.listBudgets.execute({ userId: user.id });
    return budgets.map(({ budget, limits }) => toBudgetResponse(budget, limits));
  }

  @Post()
  async create(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(createBudgetSchema, 'Invalid body')) body: CreateBudgetBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<BudgetResponse> {
    const { budget, limits, created } = await this.createBudget
      .execute({
        id: body.id,
        userId: user.id,
        categoryId: body.categoryId,
        listId: body.listId,
        kind: body.kind,
        periodUnit: body.periodUnit,
        periodCount: body.periodCount,
        startDate: fromISODate(body.startDate),
        initialLimitAmount: body.amount,
      })
      .catch(rethrowAsBudgetHttpError);
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toBudgetResponse(budget, limits);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.deleteBudget.execute({ userId: user.id, id }).catch(rethrowAsBudgetHttpError);
  }

  @Get(':id/alerts')
  async listAlerts(@CurrentUser() user: User, @Param('id') id: string): Promise<BudgetAlertResponse[]> {
    const { alerts } = await this.getBudget.execute({ userId: user.id, id }).catch(rethrowAsBudgetHttpError);
    return alerts.map(toBudgetAlertResponse);
  }

  @Put(':id/alerts')
  async replaceAlerts(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body(new UnprocessableEntitySchemaPipe(budgetAlertsSchema, 'Invalid body')) body: BudgetAlertsBody,
  ): Promise<BudgetAlertResponse[]> {
    const { alerts } = await this.replaceBudgetAlerts
      .execute({ userId: user.id, budgetId: id, alerts: body.alerts })
      .catch(rethrowAsBudgetHttpError);
    return alerts.map(toBudgetAlertResponse);
  }

  @Put(':id/limits/:effectiveFrom')
  async setLimit(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body(new UnprocessableEntitySchemaPipe(budgetLimitSchema, 'Invalid body')) body: BudgetLimitBody,
    @Param('effectiveFrom', new UnprocessableEntitySchemaPipe(isoDateField, INVALID_PERIOD_START_MESSAGE)) effectiveFromValidatedBeforeBody: string,
  ): Promise<BudgetResponse> {
    const { budget, limits } = await this.setBudgetLimit
      .execute({ userId: user.id, budgetId: id, effectiveFrom: fromISODate(effectiveFromValidatedBeforeBody), amount: body.amount })
      .catch(rethrowAsBudgetHttpError);
    return toBudgetResponse(budget, limits);
  }
}
