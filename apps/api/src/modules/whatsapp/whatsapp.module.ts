import { Module } from '@nestjs/common';

import { CategoryModule } from '../category/index';
import { TransactionModule } from '../transaction/index';
import { UserPreferenceModule } from '../user-preference/user-preference.module';
import { UserModule } from '../user/user.module';
import { WhatsappMessageInterpreter } from './application/interpretation/whatsapp-message-interpreter';
import { ConsumeLinkCodeUseCase } from './application/use-cases/consume-link-code/consume-link-code.use-case';
import { GenerateLinkCodeUseCase } from './application/use-cases/generate-link-code/generate-link-code.use-case';
import { GetWhatsappConnectionUseCase } from './application/use-cases/get-whatsapp-connection/get-whatsapp-connection.use-case';
import { HandleIncomingMessageUseCase } from './application/use-cases/handle-incoming-message/handle-incoming-message.use-case';
import { UnlinkWhatsappUseCase } from './application/use-cases/unlink-whatsapp/unlink-whatsapp.use-case';
import { WhatsappChannel } from './domain/whatsapp-channel';
import { WhatsappLedger } from './domain/whatsapp-ledger/whatsapp-ledger';
import { WhatsappLinkCodeRepository } from './domain/whatsapp-link-code/whatsapp-link-code.repository';
import { WhatsappLinkRepository } from './domain/whatsapp-link/whatsapp-link.repository';
import { WhatsappMessageRepository } from './domain/whatsapp-message/whatsapp-message.repository';
import { WhatsappMessenger } from './domain/whatsapp-messenger';
import { WhatsappCloudMessenger } from './infrastructure/messenger/whatsapp-cloud.messenger';
import { ConfiguredWhatsappChannel } from './infrastructure/whatsapp-channel/configured-whatsapp-channel';
import { PrismaWhatsappLinkCodeRepository } from './infrastructure/whatsapp-link-code/prisma-whatsapp-link-code.repository';
import { PrismaWhatsappLinkRepository } from './infrastructure/whatsapp-link/prisma-whatsapp-link.repository';
import { TransactionWhatsappLedger } from './infrastructure/whatsapp-ledger/transaction-whatsapp-ledger';
import { PrismaWhatsappMessageRepository } from './infrastructure/whatsapp-message/prisma-whatsapp-message.repository';
import { WhatsappConnectionController } from './presentation/http/whatsapp-connection.controller';
import { WhatsappWebhookController } from './presentation/http/whatsapp-webhook.controller';

@Module({
  imports: [CategoryModule, TransactionModule, UserModule, UserPreferenceModule],
  controllers: [WhatsappConnectionController, WhatsappWebhookController],
  providers: [
    GetWhatsappConnectionUseCase,
    GenerateLinkCodeUseCase,
    ConsumeLinkCodeUseCase,
    UnlinkWhatsappUseCase,
    HandleIncomingMessageUseCase,
    WhatsappMessageInterpreter,
    ConfiguredWhatsappChannel,
    { provide: WhatsappChannel, useExisting: ConfiguredWhatsappChannel },
    { provide: WhatsappLinkRepository, useClass: PrismaWhatsappLinkRepository },
    { provide: WhatsappLinkCodeRepository, useClass: PrismaWhatsappLinkCodeRepository },
    { provide: WhatsappMessageRepository, useClass: PrismaWhatsappMessageRepository },
    { provide: WhatsappMessenger, useClass: WhatsappCloudMessenger },
    { provide: WhatsappLedger, useClass: TransactionWhatsappLedger },
  ],
  exports: [GenerateLinkCodeUseCase, ConsumeLinkCodeUseCase, UnlinkWhatsappUseCase, HandleIncomingMessageUseCase],
})
export class WhatsappModule {}
