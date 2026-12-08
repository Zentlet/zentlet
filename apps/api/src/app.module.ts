import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { ConfigModule, ConfigService, type ConfigType } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { ResilienceModule } from '@nestjs/resilience';
import appConfig from './config/app/app.config';
import appleConfig from './config/apple/apple.config';
import githubConfig from './config/github/github.config';
import googleConfig from './config/google/google.config';
import { configurations } from './config/registry';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { buildAuthenticationOptions } from './modules/auth/authentication-options';
import { BillingModule } from './modules/billing/billing.module';
import { BudgetModule } from './modules/budget/budget.module';
import { CategoryModule } from './modules/category/category.module';
import { FeatureFlagModule } from './modules/feature-flag/feature-flag.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { HealthModule } from './health/health.module';
import { InboxModule } from './modules/inbox/inbox.module';
import { LegalModule } from './modules/legal';
import { AccountModule } from './modules/account/account.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { NotificationModule } from './modules/notification/notification.module';
import { UserPreferenceModule } from './modules/user-preference/user-preference.module';
import { RecurringModule } from './modules/recurring/recurring.module';
import { TransactionModule } from './modules/transaction/transaction.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { AiModule } from './shared/infrastructure/ai/ai.module';
import { BackgroundModule } from './shared/infrastructure/background/background.module';
import { EmailModule } from './shared/infrastructure/email/email.module';
import { KvModule } from './shared/infrastructure/kv/kv.module';
import { LocksModule } from './shared/infrastructure/locks/locks.module';
import { LoggerModule } from './shared/infrastructure/logger/logger.module';
import { RateLimitModule } from './shared/infrastructure/rate-limit/rate-limit.module';
import { PrismaModule } from './shared/infrastructure/prisma/prisma.module';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: configurations }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        appKey: config.get('OBSERVE_APP_KEY', 'YOUR_APP_KEY'),
        appSecret: config.get('OBSERVE_APP_SECRET', 'YOUR_APP_SECRET'),
        serviceId: 'api',
      }),
    }),
    AuthenticationModule.forRootAsync({
      inject: [
        appConfig.KEY,
        googleConfig.KEY,
        githubConfig.KEY,
        appleConfig.KEY,
      ],
      useFactory: (
        config: ConfigType<typeof appConfig>,
        google: ConfigType<typeof googleConfig>,
        github: ConfigType<typeof githubConfig>,
        apple: ConfigType<typeof appleConfig>,
      ) =>
        buildAuthenticationOptions({
          ...config,
          google,
          github,
          appleWebEnabled: Boolean(apple.web),
        }),
    }),
    ResilienceModule.forRoot({
      presets: {
        mercadopago: {
          timeout: '10s',
          circuitBreaker: { failureRateThreshold: 50, minimumCalls: 10, openDuration: '30s' },
        },
        whatsapp: {
          timeout: '10s',
          circuitBreaker: { failureRateThreshold: 50, minimumCalls: 10, openDuration: '30s' },
        },
        email: {
          timeout: '10s',
          circuitBreaker: { failureRateThreshold: 50, minimumCalls: 10, openDuration: '30s' },
        },
      },
    }),
    LoggerModule,
    PrismaModule,
    EmailModule,
    KvModule,
    RateLimitModule,
    LocksModule,
    BackgroundModule,
    HealthModule,
    AiModule,
    AuthModule,
    BillingModule,
    CategoryModule,
    TransactionModule,
    BudgetModule,
    RecurringModule,
    FeedbackModule,
    UserPreferenceModule,
    FeatureFlagModule,
    NotificationModule,
    InboxModule,
    WhatsappModule,
    MaintenanceModule,
    LegalModule,
    AccountModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
