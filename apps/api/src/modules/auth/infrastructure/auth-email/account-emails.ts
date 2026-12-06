import type { Email } from '../../../../shared/infrastructure/email/email';

const SITE_NAME = 'Zentlet';

const COPY = {
  verify: {
    subject: 'Confirma tu correo en Zentlet',
    body: 'Confirma tu correo para empezar a registrar tus gastos.',
    action: 'Confirmar correo',
    footer: 'Si no creaste una cuenta en Zentlet, ignora este mensaje.',
  },
  reset: {
    subject: 'Restablece tu contraseña de Zentlet',
    body: 'Recibimos una solicitud para cambiar tu contraseña. El enlace vence en 1 hora.',
    action: 'Elegir una contraseña nueva',
    footer: 'Si no lo pediste, ignora este mensaje: tu contraseña no cambiará.',
  },
  magicLink: {
    subject: 'Tu enlace para entrar a Zentlet',
    body: 'Usa este enlace para entrar a tu cuenta. Funciona una sola vez y vence en 15 minutos.',
    action: 'Entrar a Zentlet',
    footer: 'Si no lo pediste, ignora este mensaje.',
  },
} as const;

const GREETING = (name: string) => (name ? `Hola, ${name}:` : 'Hola:');
const FALLBACK_LINK =
  'Si el botón no funciona, copia este enlace en tu navegador:';

type AccountEmailData = { to: string; name: string; url: string };
type MagicLinkEmailData = { to: string; url: string; code?: string };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function renderEmail(
  kind: keyof typeof COPY,
  { to, name, url }: AccountEmailData,
): Email {
  const { subject, body, action, footer } = COPY[kind];
  const greeting = GREETING(name);
  const safeUrl = escapeHtml(url);

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background:#f6f6f4;font-family:system-ui,-apple-system,sans-serif;color:#1c1c1a">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
      <p style="margin:0 0 24px;font-size:20px;font-weight:700">${SITE_NAME}</p>
      <p style="margin:0 0 12px;font-size:15px">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5">${escapeHtml(body)}</p>
      <a href="${safeUrl}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:12px">${escapeHtml(action)}</a>
      <p style="margin:24px 0 4px;font-size:12px;color:#6b6b66">${FALLBACK_LINK}</p>
      <p style="margin:0 0 24px;font-size:12px;word-break:break-all"><a href="${safeUrl}" style="color:#6b6b66">${safeUrl}</a></p>
      <p style="margin:0;font-size:12px;color:#6b6b66">${escapeHtml(footer)}</p>
    </div>
  </body>
</html>`;

  const text = [greeting, '', body, '', `${action}: ${url}`, '', footer].join(
    '\n',
  );

  return { to, subject, html, text };
}

export function magicLinkEmail({ to, url, code }: MagicLinkEmailData): Email {
  const email = renderEmail('magicLink', { to, name: '', url });
  if (!code) {
    return email;
  }

  const codeLine = `Tu código para entrar es ${code}. Escríbelo en la pantalla donde lo pediste.`;
  return {
    ...email,
    subject: `${code} es tu código para entrar a Zentlet`,
    html: email.html.replace(
      '<a href=',
      `<p style="margin:0 0 24px;font-size:24px;font-weight:700;letter-spacing:4px">${escapeHtml(code)}</p><a href=`,
    ),
    text: `${codeLine}\n\n${email.text}`,
  };
}

export const verificationEmail = (data: AccountEmailData) =>
  renderEmail('verify', data);

export const resetPasswordEmail = (data: AccountEmailData) =>
  renderEmail('reset', data);
