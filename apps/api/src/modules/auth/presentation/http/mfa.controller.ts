import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  Authenticate,
  CurrentSession,
  CurrentUser,
  MfaService,
  Public,
  SessionService,
  TokenService,
  SignInService,
  type SessionRecord,
} from '@nestjs/authentication';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';
import {
  confirmMfaSchema,
  disableMfaSchema,
  verifyMfaSchema,
  type ConfirmMfaBody,
  type DisableMfaBody,
  type VerifyMfaBody,
} from './schemas/mfa.schema';

const INVALID_CODE = { code: 'INVALID_CODE', message: 'Invalid code' };

@UseGuards(RateLimitGuard)
@Controller('auth/mfa')
export class MfaController {
  constructor(
    private readonly mfaService: MfaService,
    private readonly signInService: SignInService,
    private readonly sessionService: SessionService,
    private readonly tokenService: TokenService,
  ) {}

  @Get()
  async status(@CurrentUser('id') userId: string) {
    const enrolled = await this.mfaService.isEnrolled(userId);
    return {
      enrolled,
      recoveryCodesRemaining: enrolled
        ? await this.mfaService.remainingRecoveryCodes(userId)
        : 0,
    };
  }

  @RateLimit({ name: 'mfa-enroll', limit: 10, windowSeconds: 60 })
  @Post('enroll')
  enroll(
    @CurrentUser('id') userId: string,
    @CurrentUser('email') email: string,
  ) {
    return this.mfaService.enroll(userId, email);
  }

  @Authenticate({ mfa: true })
  @RateLimit({ name: 'mfa-enroll', limit: 10, windowSeconds: 60 })
  @Post('replace')
  replace(
    @CurrentUser('id') userId: string,
    @CurrentUser('email') email: string,
  ) {
    return this.mfaService.enroll(userId, email, { replace: true });
  }

  @RateLimit({ name: 'mfa-confirm', limit: 10, windowSeconds: 60 })
  @Post('confirm')
  @HttpCode(200)
  async confirm(
    @CurrentUser('id') userId: string,
    @Body({ schema: confirmMfaSchema }) body: ConfirmMfaBody,
  ) {
    if (!(await this.signInService.confirmMfa(userId, body.code))) {
      throw new UnauthorizedException(INVALID_CODE);
    }
    return {
      recoveryCodes: await this.mfaService.generateRecoveryCodes(userId),
    };
  }

  @Public()
  @RateLimit({ name: 'mfa-verify', limit: 10, windowSeconds: 60 })
  @Post('verify')
  @HttpCode(200)
  async verify(@Body({ schema: verifyMfaSchema }) body: VerifyMfaBody) {
    const issued = await this.signInService.completeMfa({
      code: body.code,
      recoveryCode: body.recoveryCode,
    });
    if (!issued) {
      throw new UnauthorizedException(INVALID_CODE);
    }
    return { mfa: issued.session.mfa };
  }

  @Authenticate({ mfa: true })
  @RateLimit({ name: 'mfa-disable', limit: 5, windowSeconds: 60 })
  @Post('disable')
  @HttpCode(204)
  async disable(
    @CurrentUser('id') userId: string,
    @CurrentSession() currentSession: SessionRecord,
    @Body({ schema: disableMfaSchema }) body: DisableMfaBody,
  ) {
    if (!(await this.mfaService.verifyTotp(userId, body.code))) {
      throw new UnauthorizedException(INVALID_CODE);
    }
    await this.mfaService.disable(userId);
    await this.sessionService.revokeAll(userId, { except: currentSession.id });
    await this.tokenService.revokeAll(userId);
  }
}
