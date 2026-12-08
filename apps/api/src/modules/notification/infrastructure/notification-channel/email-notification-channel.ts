import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

import appConfig from '../../../../config/app/app.config';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { GetUserPreferenceUseCase } from '../../../user-preference/application/use-cases/get-user-preference/get-user-preference.use-case';
import { DEFAULT_LANGUAGE, type Language } from '../../../user-preference/domain/user-preference';
import { NotificationChannel } from '../../domain/notification-channel/notification-channel';
import type { NotificationRecipient } from '../../domain/notification-delivery/notification-delivery';
import type { Notification } from '../../domain/notification/notification';
import { notificationEmail } from './notification-email';
import { notificationMessage } from './notification-message';

@Injectable()
export class EmailNotificationChannel extends NotificationChannel {
  readonly name = 'email';

  constructor(
    private readonly emailService: EmailService,
    private readonly getUserPreference: GetUserPreferenceUseCase,
    @Inject(appConfig.KEY) private readonly config: ConfigType<typeof appConfig>,
  ) {
    super();
  }

  async send(notification: Notification, recipient: NotificationRecipient): Promise<boolean> {
    const language = await this.recipientLanguage(notification.userId);
    const message = notificationMessage(language, notification);
    if (!message) {
      return false;
    }

    const email = notificationEmail(language, { to: recipient.email, name: recipient.name, ...message, appUrl: this.config.appUrl });
    return this.emailService.send(email);
  }

  private async recipientLanguage(userId: string): Promise<Language> {
    const preference = await this.getUserPreference.execute({ userId });
    return preference?.language ?? DEFAULT_LANGUAGE;
  }
}
