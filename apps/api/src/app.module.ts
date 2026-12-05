import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { configurations } from './config/registry';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { BudgetModule } from './modules/budget/budget.module';
import { CategoryModule } from './modules/category/category.module';
import { FeatureFlagModule } from './modules/feature-flag/feature-flag.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { InboxModule } from './modules/inbox/inbox.module';
import { NotificationModule } from './modules/notification/notification.module';
import { PreferenceModule } from './modules/preference/preference.module';
import { RecurringModule } from './modules/recurring/recurring.module';
import { TransactionModule } from './modules/transaction/transaction.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { AiModule } from './shared/infrastructure/ai/ai.module';
import { BackgroundModule } from './shared/infrastructure/background/background.module';
import { EmailModule } from './shared/infrastructure/email/email.module';
import { KvModule } from './shared/infrastructure/kv/kv.module';
import { LoggerModule } from './shared/infrastructure/logger/logger.module';
import { PrismaModule } from './shared/infrastructure/prisma/prisma.module';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: configurations }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'api',
    }),
    LoggerModule,
    PrismaModule,
    EmailModule,
    KvModule,
    BackgroundModule,
    AiModule,
    AuthModule,
    BillingModule,
    CategoryModule,
    TransactionModule,
    BudgetModule,
    RecurringModule,
    FeedbackModule,
    PreferenceModule,
    FeatureFlagModule,
    NotificationModule,
    InboxModule,
    WhatsappModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
