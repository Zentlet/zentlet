import { Module } from '@nestjs/common';

import { CategoryModule } from '../category/index';
import { TransactionModule } from '../transaction/index';
import { ConsumeLinkCodeUseCase } from './application/use-cases/consume-link-code/consume-link-code.use-case';
import { GenerateLinkCodeUseCase } from './application/use-cases/generate-link-code/generate-link-code.use-case';
import { HandleIncomingMessageUseCase } from './application/use-cases/handle-incoming-message/handle-incoming-message.use-case';
import { UnlinkWhatsappUseCase } from './application/use-cases/unlink-whatsapp/unlink-whatsapp.use-case';
import { WhatsappLedger } from './domain/whatsapp-ledger/whatsapp-ledger';
import { WhatsappLinkCodeRepository } from './domain/whatsapp-link-code/whatsapp-link-code.repository';
import { WhatsappLinkRepository } from './domain/whatsapp-link/whatsapp-link.repository';
import { WhatsappMessageRepository } from './domain/whatsapp-message/whatsapp-message.repository';
import { WhatsappMessenger } from './domain/whatsapp-messenger';
import { PrismaWhatsappLinkCodeRepository } from './infrastructure/whatsapp-link-code/prisma-whatsapp-link-code.repository';
import { PrismaWhatsappLinkRepository } from './infrastructure/whatsapp-link/prisma-whatsapp-link.repository';
import { PrismaWhatsappMessageRepository } from './infrastructure/whatsapp-message/prisma-whatsapp-message.repository';
import { TransactionWhatsappLedger } from './infrastructure/whatsapp-ledger/transaction-whatsapp-ledger';
import { WhatsappCloudMessenger } from './infrastructure/messenger/whatsapp-cloud.messenger';

@Module({
  imports: [CategoryModule, TransactionModule],
  providers: [
    GenerateLinkCodeUseCase,
    ConsumeLinkCodeUseCase,
    UnlinkWhatsappUseCase,
    HandleIncomingMessageUseCase,
    { provide: WhatsappLinkRepository, useClass: PrismaWhatsappLinkRepository },
    { provide: WhatsappLinkCodeRepository, useClass: PrismaWhatsappLinkCodeRepository },
    { provide: WhatsappMessageRepository, useClass: PrismaWhatsappMessageRepository },
    { provide: WhatsappMessenger, useClass: WhatsappCloudMessenger },
    { provide: WhatsappLedger, useClass: TransactionWhatsappLedger },
  ],
  exports: [GenerateLinkCodeUseCase, ConsumeLinkCodeUseCase, UnlinkWhatsappUseCase, HandleIncomingMessageUseCase],
})
export class WhatsappModule {}
