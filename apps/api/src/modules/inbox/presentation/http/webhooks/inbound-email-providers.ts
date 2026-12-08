import type { InboundEmail } from '../../../domain/inbox-transaction/inbox-transaction';
import { type PostmarkInbound, postmarkInboundSchema } from '../schemas/postmark-inbound.schema';

type InboundEmailProvider = (payload: unknown) => InboundEmail | null;

function receivedAt(value: string | undefined, now: Date): Date {
  const parsed = value ? new Date(value) : now;
  return Number.isNaN(parsed.getTime()) ? now : parsed;
}

function fromPostmark(payload: PostmarkInbound, now: Date): InboundEmail {
  const listedRecipients = [...(payload.ToFull ?? []), ...(payload.CcFull ?? []), ...(payload.BccFull ?? [])].map(
    (recipient) => recipient.Email,
  );
  return {
    messageId: payload.MessageID,
    from: payload.From,
    recipients: [payload.OriginalRecipient, ...listedRecipients].filter((value): value is string => Boolean(value)),
    subject: payload.Subject,
    text: payload.TextBody,
    html: payload.HtmlBody,
    headers: payload.Headers.map(({ Name, Value }) => ({ name: Name, value: Value })),
    receivedAt: receivedAt(payload.Date, now),
  };
}

const PROVIDERS: Record<string, InboundEmailProvider> = {
  postmark: (payload) => {
    const parsed = postmarkInboundSchema.safeParse(payload);
    if (!parsed.success) {
      return null;
    }
    return fromPostmark(parsed.data, new Date());
  },
};

export function inboundEmailProvider(name: string): InboundEmailProvider | null {
  return Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : null;
}
