import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  PasskeyService,
  Public,
  type PasskeyAuthenticationResponse,
  type PasskeyRegistrationResponse,
} from '@nestjs/authentication';
import { RateLimitGuard } from '../guard/rate-limit.guard';
import { RateLimit } from '../guard/rate-limit.types';

@UseGuards(RateLimitGuard)
@Controller('auth/passkeys')
export class PasskeyController {
  constructor(private readonly passkeyService: PasskeyService) {}

  @RateLimit({ name: 'passkey-register', limit: 10, windowSeconds: 60 })
  @Post('registration/options')
  @HttpCode(200)
  registrationOptions(
    @CurrentUser('id') userId: string,
    @CurrentUser('email') email: string,
  ) {
    return this.passkeyService.registrationOptions({ id: userId, name: email });
  }

  @RateLimit({ name: 'passkey-register', limit: 10, windowSeconds: 60 })
  @Post('registration')
  async register(
    @CurrentUser('id') userId: string,
    @Body() body: PasskeyRegistrationResponse,
  ) {
    const passkey = await this.passkeyService.verifyRegistration(userId, body);
    return { id: passkey.id, createdAt: passkey.createdAt };
  }

  @Get()
  async list(@CurrentUser('id') userId: string) {
    const passkeys = await this.passkeyService.listPasskeys(userId);
    return passkeys.map(({ id, createdAt, lastUsedAt }) => ({
      id,
      createdAt,
      lastUsedAt,
    }));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    await this.passkeyService.removePasskey(userId, id);
  }

  @Public()
  @RateLimit({ name: 'passkey-login', limit: 20, windowSeconds: 60 })
  @Post('authentication/options')
  @HttpCode(200)
  authenticationOptions() {
    return this.passkeyService.authenticationOptions();
  }

  @Public()
  @RateLimit({ name: 'passkey-login', limit: 20, windowSeconds: 60 })
  @Post('authentication')
  @HttpCode(200)
  async authenticate(@Body() body: PasskeyAuthenticationResponse) {
    const result = await this.passkeyService.authenticate(body);
    if (!result) {
      throw new UnauthorizedException({
        code: 'PASSKEY_REFUSED',
        message: 'Passkey refused',
      });
    }
    return { mfaRequired: result.session.mfa === 'pending' };
  }
}
