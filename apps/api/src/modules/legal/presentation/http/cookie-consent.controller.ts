import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Headers, HttpException, HttpStatus, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';

import { RateLimitService } from '../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { UnprocessableEntitySchemaPipe } from '../../../../shared/presentation/http/unprocessable-entity-schema.pipe';
import type { User } from '../../../user/domain/user';
import { RecordCookieConsentUseCase } from '../../application/use-cases/record-cookie-consent/record-cookie-consent.use-case';
import { SyncCookieConsentUseCase } from '../../application/use-cases/sync-cookie-consent/sync-cookie-consent.use-case';
import { type RecordedCookieConsentResponse, toCookieConsentResponse } from './cookie-consent.response';
import { type RecordCookieConsentBody, recordCookieConsentSchema } from './schemas/record-cookie-consent.schema';
import { type SyncCookieConsentBody, syncCookieConsentSchema } from './schemas/sync-cookie-consent.schema';

const CONSENTS_PER_HOUR = 30;
const HOUR_IN_SECONDS = 60 * 60;

@Controller('api/cookie-consent')
export class CookieConsentController {
  constructor(
    private readonly recordCookieConsent: RecordCookieConsentUseCase,
    private readonly syncCookieConsent: SyncCookieConsentUseCase,
    private readonly rateLimitService: RateLimitService,
  ) {}

  @Post()
  @Authenticate({ optional: true })
  async record(
    @CurrentUser() user: User | null,
    @Body(new UnprocessableEntitySchemaPipe(recordCookieConsentSchema, 'Invalid body')) body: RecordCookieConsentBody,
    @Headers('user-agent') userAgent: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RecordedCookieConsentResponse> {
    const clientIpOrVisitorId = request.ip ?? body.visitorId;
    const { allowed } = await this.rateLimitService.hit(
      `cookie-consent:${clientIpOrVisitorId}`,
      CONSENTS_PER_HOUR,
      HOUR_IN_SECONDS * 1000,
    );
    if (!allowed) {
      response.setHeader('Retry-After', String(HOUR_IN_SECONDS));
      throw new HttpException({ message: 'Too many requests' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const consent = await this.recordCookieConsent.execute({
      userId: user?.id ?? null,
      visitorId: body.visitorId,
      granted: body.granted,
      policyVersion: body.policyVersion,
      source: body.source,
      userAgent: userAgent ?? null,
    });
    return { id: consent.id };
  }

  @Post('sync')
  async sync(
    @CurrentUser() user: User,
    @Body(new UnprocessableEntitySchemaPipe(syncCookieConsentSchema, 'Invalid body')) body: SyncCookieConsentBody,
    @Res() response: Response,
  ): Promise<void> {
    const latest = await this.syncCookieConsent.execute({ userId: user.id, visitorId: body.visitorId });
    response.status(HttpStatus.OK).json(latest ? toCookieConsentResponse(latest) : null);
  }
}
