import type { Email } from '../../../../shared/infrastructure/email/email';
import type { TransactionListInviteEmailLocale } from '../../domain/transaction-list-invite/transaction-list-invite-mailer';

const SITE_NAME = 'Zentlet';

const COPY = {
  es: {
    subject: (inviter: string, list: string) => `${inviter} te invitó a la lista ${list} en Zentlet`,
    body: (inviter: string, list: string) =>
      `${inviter} quiere compartir contigo la lista «${list}» para registrar juntos sus gastos. La invitación vence en 7 días y sirve para una sola persona.`,
    action: 'Ver invitación',
    footer: 'Si no esperabas esta invitación, ignora este mensaje.',
    greeting: 'Hola:',
    fallbackLink: 'Si el botón no funciona, copia este enlace en tu navegador:',
  },
  en: {
    subject: (inviter: string, list: string) => `${inviter} invited you to the list ${list} on Zentlet`,
    body: (inviter: string, list: string) =>
      `${inviter} wants to share the list "${list}" with you to track its expenses together. The invite expires in 7 days and works for one person.`,
    action: 'View invite',
    footer: "If you weren't expecting this invite, ignore this message.",
    greeting: 'Hi,',
    fallbackLink: "If the button doesn't work, paste this link into your browser:",
  },
} as const;

type TransactionListInviteEmailContent = {
  to: string;
  inviterName: string;
  listName: string;
  url: string;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function transactionListInviteEmail(
  locale: TransactionListInviteEmailLocale,
  { to, inviterName, listName, url }: TransactionListInviteEmailContent,
): Email {
  const copy = COPY[locale];
  const subject = copy.subject(inviterName, listName);
  const body = copy.body(inviterName, listName);
  const safeUrl = escapeHtml(url);

  const html = `<!doctype html>
<html lang="${locale}">
  <body style="margin:0;padding:32px 16px;background:#f6f6f4;font-family:system-ui,-apple-system,sans-serif;color:#1c1c1a">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
      <p style="margin:0 0 24px;font-size:20px;font-weight:700">${SITE_NAME}</p>
      <p style="margin:0 0 12px;font-size:15px">${escapeHtml(copy.greeting)}</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5">${escapeHtml(body)}</p>
      <a href="${safeUrl}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:12px">${escapeHtml(copy.action)}</a>
      <p style="margin:24px 0 4px;font-size:12px;color:#6b6b66">${copy.fallbackLink}</p>
      <p style="margin:0 0 24px;font-size:12px;word-break:break-all"><a href="${safeUrl}" style="color:#6b6b66">${safeUrl}</a></p>
      <p style="margin:0;font-size:12px;color:#6b6b66">${escapeHtml(copy.footer)}</p>
    </div>
  </body>
</html>`;

  const text = [copy.greeting, '', body, '', `${copy.action}: ${url}`, '', copy.footer].join('\n');

  return { to, subject, html, text };
}
