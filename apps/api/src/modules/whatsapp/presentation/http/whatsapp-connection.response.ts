import type { GeneratedLinkCode } from '../../application/use-cases/generate-link-code/generate-link-code.use-case';
import type { WhatsappConnection } from '../../application/use-cases/get-whatsapp-connection/get-whatsapp-connection.use-case';

export type WhatsappConnectionResponse = {
  isAvailable: boolean;
  phone: string | null;
  linkedAt: string | null;
};

export type WhatsappLinkCodeResponse = {
  code: string;
  url: string;
  expiresAt: string;
};

export function toWhatsappConnectionResponse(connection: WhatsappConnection): WhatsappConnectionResponse {
  return {
    isAvailable: connection.isAvailable,
    phone: connection.phone,
    linkedAt: connection.linkedAt?.toISOString() ?? null,
  };
}

export function toWhatsappLinkCodeResponse(linkCode: GeneratedLinkCode): WhatsappLinkCodeResponse {
  return { code: linkCode.code, url: linkCode.url, expiresAt: linkCode.expiresAt.toISOString() };
}
