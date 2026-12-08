import type { Email } from '../../../../shared/infrastructure/email/email';
import { DEFAULT_LANGUAGE, type Language } from '../../../user-preference/domain/user-preference';
import type { NotificationText } from './notification-message';

const SITE_NAME = 'Zentlet';
const APP_ROUTE = '/admin';

const COPY = {
  es: {
    greeting: (name: string) => `Hola, ${name}:`,
    anonymousGreeting: 'Hola:',
    action: 'Abrir Zentlet',
    footer: 'Recibes este correo porque tienes presupuestos activos en Zentlet.',
    fallbackLink: 'Si el botón no funciona, copia este enlace en tu navegador:',
  },
  en: {
    greeting: (name: string) => `Hi ${name},`,
    anonymousGreeting: 'Hi,',
    action: 'Open Zentlet',
    footer: "You're receiving this email because you have active budgets in Zentlet.",
    fallbackLink: "If the button doesn't work, paste this link into your browser:",
  },
} as const satisfies Record<Language, unknown>;

type NotificationEmailContent = NotificationText & {
  to: string;
  name: string;
  appUrl: string;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function localizedAppUrl(language: Language, appUrl: string): string {
  const languagePrefix = language === DEFAULT_LANGUAGE ? '' : `/${language}`;
  return `${appUrl}${languagePrefix}${APP_ROUTE}`;
}

export function notificationEmail(language: Language, { to, name, title, body, appUrl }: NotificationEmailContent): Email {
  const copy = COPY[language];
  const greeting = name ? copy.greeting(name) : copy.anonymousGreeting;
  const message = `${title}. ${body}`;
  const url = localizedAppUrl(language, appUrl);
  const safeUrl = escapeHtml(url);

  const html = `<!doctype html>
<html lang="${language}">
  <body style="margin:0;padding:32px 16px;background:#f6f6f4;font-family:system-ui,-apple-system,sans-serif;color:#1c1c1a">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
      <p style="margin:0 0 24px;font-size:20px;font-weight:700">${SITE_NAME}</p>
      <p style="margin:0 0 12px;font-size:15px">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5">${escapeHtml(message)}</p>
      <a href="${safeUrl}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:12px">${escapeHtml(copy.action)}</a>
      <p style="margin:24px 0 4px;font-size:12px;color:#6b6b66">${copy.fallbackLink}</p>
      <p style="margin:0 0 24px;font-size:12px;word-break:break-all"><a href="${safeUrl}" style="color:#6b6b66">${safeUrl}</a></p>
      <p style="margin:0;font-size:12px;color:#6b6b66">${escapeHtml(copy.footer)}</p>
    </div>
  </body>
</html>`;

  const text = [greeting, '', message, '', `${copy.action}: ${url}`, '', copy.footer].join('\n');

  return { to, subject: title, html, text };
}
