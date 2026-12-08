import { CurrentUser } from '@nestjs/authentication';
import { Controller, Delete, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';

import type { User } from '../../../user/domain/user';
import { GenerateLinkCodeUseCase } from '../../application/use-cases/generate-link-code/generate-link-code.use-case';
import { GetWhatsappConnectionUseCase } from '../../application/use-cases/get-whatsapp-connection/get-whatsapp-connection.use-case';
import { UnlinkWhatsappUseCase } from '../../application/use-cases/unlink-whatsapp/unlink-whatsapp.use-case';
import {
  toWhatsappConnectionResponse,
  toWhatsappLinkCodeResponse,
  type WhatsappConnectionResponse,
  type WhatsappLinkCodeResponse,
} from './whatsapp-connection.response';
import { whatsappNotAvailable, whatsappNotLinked } from './whatsapp-http-errors';

@Controller('api/whatsapp/connection')
export class WhatsappConnectionController {
  constructor(
    private readonly getWhatsappConnection: GetWhatsappConnectionUseCase,
    private readonly generateLinkCode: GenerateLinkCodeUseCase,
    private readonly unlinkWhatsapp: UnlinkWhatsappUseCase,
  ) {}

  @Get()
  async getConnection(@CurrentUser() user: User): Promise<WhatsappConnectionResponse> {
    return toWhatsappConnectionResponse(await this.getWhatsappConnection.execute({ userId: user.id }));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createLinkCode(@CurrentUser() user: User): Promise<WhatsappLinkCodeResponse> {
    const result = await this.generateLinkCode.execute({ userId: user.id });
    if (result.status === 'not_available') {
      throw whatsappNotAvailable();
    }

    return toWhatsappLinkCodeResponse(result.linkCode);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  async unlink(@CurrentUser() user: User): Promise<WhatsappConnectionResponse> {
    const result = await this.unlinkWhatsapp.execute({ userId: user.id });
    if (result.status === 'not_linked') {
      throw whatsappNotLinked();
    }

    return toWhatsappConnectionResponse(await this.getWhatsappConnection.execute({ userId: user.id }));
  }
}
