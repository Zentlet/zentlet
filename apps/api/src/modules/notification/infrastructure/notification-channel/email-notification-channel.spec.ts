import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '../../../../config/app/app-config.type';
import type { Email } from '../../../../shared/infrastructure/email/email';
import type { EmailService } from '../../../../shared/infrastructure/email/email.service';
import { GetUserPreferenceUseCase } from '../../../user-preference/application/use-cases/get-user-preference/get-user-preference.use-case';
import type { Language } from '../../../user-preference/domain/user-preference';
import { InMemoryUserPreferenceRepository } from '../../../user-preference/infrastructure/in-memory-user-preference.repository';
import type { NotificationRecipient } from '../../domain/notification-delivery/notification-delivery';
import type { Notification } from '../../domain/notification/notification';
import { EmailNotificationChannel } from './email-notification-channel';

const RECIPIENT_ID = 'user-1';
const APP_URL = 'https://zentlet.app';

const emailsRenderedByAppsWeb: Record<string, Email> = JSON.parse(
  readFileSync(join(__dirname, 'notification-emails.expected.json'), 'utf8'),
);

const budget = { budgetId: 'b1', categoryName: 'Comida & <Casa>', currency: 'PEN', spent: 905, limit: 1000, periodFrom: '2026-09-01' };

const NOTIFICATIONS_BY_TYPE: Record<string, { data: Record<string, unknown>; recipientName: string }> = {
  'budget.alert': { data: budget, recipientName: "Ana O'Brien" },
  'budget.exceeded': { data: { ...budget, currency: 'USD', spent: 1234.5, limit: 1000 }, recipientName: "Ana O'Brien" },
  'list.joined': { data: { listId: 'l1', listName: 'Casa', memberName: 'Julia' }, recipientName: "Ana O'Brien" },
  'list.owned': { data: { listId: 'l1', listName: 'Viaje a Cusco' }, recipientName: '' },
};

function notificationOf(type: string, data: Record<string, unknown>): Notification {
  return { id: 'n1', userId: RECIPIENT_ID, type, data, dedupeKey: null, readAt: null, createdAt: new Date('2026-09-20T12:00:00Z') };
}

function setup() {
  const preferences = new InMemoryUserPreferenceRepository();
  const sendEmail = vi.fn<EmailService['send']>().mockResolvedValue(true);
  const emailService = { send: sendEmail } as unknown as EmailService;
  const config = { appUrl: APP_URL } as AppConfig;
  const channel = new EmailNotificationChannel(emailService, new GetUserPreferenceUseCase(preferences), config);
  const prefersLanguage = (language: Language) => preferences.upsert(RECIPIENT_ID, { language });
  return { channel, sendEmail, prefersLanguage };
}

describe('EmailNotificationChannel', () => {
  it.each(['es', 'en'] as const)('sends the %s budget.alert email exactly like apps/web', async (language) => {
    const { channel, sendEmail, prefersLanguage } = setup();
    await prefersLanguage(language);
    const { data, recipientName } = NOTIFICATIONS_BY_TYPE['budget.alert'];

    const isSent = await channel.send(notificationOf('budget.alert', data), { email: 'ana@example.com', name: recipientName });

    expect(isSent).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(emailsRenderedByAppsWeb[`${language}:budget.alert`]);
  });

  it.each(['es', 'en'] as const)('sends the %s budget.exceeded email exactly like apps/web', async (language) => {
    const { channel, sendEmail, prefersLanguage } = setup();
    await prefersLanguage(language);
    const { data, recipientName } = NOTIFICATIONS_BY_TYPE['budget.exceeded'];

    await channel.send(notificationOf('budget.exceeded', data), { email: 'ana@example.com', name: recipientName });

    expect(sendEmail).toHaveBeenCalledWith(emailsRenderedByAppsWeb[`${language}:budget.exceeded`]);
  });

  it.each([
    ['es', 'list.joined'],
    ['en', 'list.joined'],
    ['es', 'list.owned'],
    ['en', 'list.owned'],
  ] as const)('renders the %s %s email exactly like apps/web', async (language, type) => {
    const { channel, sendEmail, prefersLanguage } = setup();
    await prefersLanguage(language);
    const { data, recipientName } = NOTIFICATIONS_BY_TYPE[type];
    const recipient: NotificationRecipient = { email: 'ana@example.com', name: recipientName };

    await channel.send(notificationOf(type, data), recipient);

    expect(sendEmail).toHaveBeenCalledWith(emailsRenderedByAppsWeb[`${language}:${type}`]);
  });

  it('writes in Spanish when the recipient has no stored preference', async () => {
    const { channel, sendEmail } = setup();
    const { data, recipientName } = NOTIFICATIONS_BY_TYPE['budget.alert'];

    await channel.send(notificationOf('budget.alert', data), { email: 'ana@example.com', name: recipientName });

    expect(sendEmail).toHaveBeenCalledWith(emailsRenderedByAppsWeb['es:budget.alert']);
  });

  it('reports the email service failure so the delivery is retried', async () => {
    const { channel, sendEmail } = setup();
    sendEmail.mockResolvedValue(false);

    const isSent = await channel.send(notificationOf('budget.alert', budget), { email: 'ana@example.com', name: 'Ana' });

    expect(isSent).toBe(false);
  });

  it('sends nothing for a notification type it has no message for', async () => {
    const { channel, sendEmail } = setup();

    const isSent = await channel.send(notificationOf('unknown.type', {}), { email: 'ana@example.com', name: 'Ana' });

    expect(isSent).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
