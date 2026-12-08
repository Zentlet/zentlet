import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

import appConfig from '../../../../config/app/app.config';
import { EmailService } from '../../../../shared/infrastructure/email/email.service';
import {
  type TransactionListInviteEmail,
  type TransactionListInviteEmailLocale,
  TransactionListInviteMailer,
} from '../../domain/transaction-list-invite/transaction-list-invite-mailer';
import { transactionListInviteEmail } from './transaction-list-invite-email';

const DEFAULT_LOCALE: TransactionListInviteEmailLocale = 'es';
const LIST_INVITE_PATH = '/admin/list/invite';

export function transactionListInviteUrl(appUrl: string, token: string, locale: TransactionListInviteEmailLocale): string {
  const localePrefix = locale === DEFAULT_LOCALE ? '' : `/${locale}`;
  return `${appUrl}${localePrefix}${LIST_INVITE_PATH}/${token}`;
}

@Injectable()
export class EmailTransactionListInviteMailer extends TransactionListInviteMailer {
  constructor(
    private readonly emailService: EmailService,
    @Inject(appConfig.KEY) private readonly config: ConfigType<typeof appConfig>,
  ) {
    super();
  }

  send({ to, token, inviterName, listName, locale }: TransactionListInviteEmail): Promise<boolean> {
    const url = transactionListInviteUrl(this.config.appUrl, token, locale);
    return this.emailService.send(transactionListInviteEmail(locale, { to, inviterName, listName, url }));
  }
}
