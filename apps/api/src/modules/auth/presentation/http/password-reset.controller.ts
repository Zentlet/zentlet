import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { PasswordResetService, Public } from '@nestjs/authentication';
import {
  emailSchema,
  resetPasswordSchema,
  type EmailBody,
  type ResetPasswordBody,
} from './auth.schemas';

@Public()
@Controller('auth/password')
export class PasswordResetController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

  @Post('forgot')
  @HttpCode(202)
  forgot(@Body({ schema: emailSchema }) body: EmailBody) {
    this.passwordResetService.request(body.email);
  }

  @Post('reset')
  @HttpCode(200)
  async reset(@Body({ schema: resetPasswordSchema }) body: ResetPasswordBody) {
    const result = await this.passwordResetService.reset(
      body.token,
      body.password,
    );
    if (!result)
      throw new BadRequestException({
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired link',
      });
    return { status: true };
  }
}
