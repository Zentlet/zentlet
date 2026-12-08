import { HttpException, HttpStatus } from '@nestjs/common';

export const whatsappNotAvailable = (): HttpException =>
  new HttpException({ message: 'WhatsApp is not available' }, HttpStatus.NOT_FOUND);

export const whatsappNotLinked = (): HttpException =>
  new HttpException({ message: 'WhatsApp is not linked' }, HttpStatus.NOT_FOUND);
