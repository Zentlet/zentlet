import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResilienceService, type ResiliencePolicy } from '@nestjs/resilience';
import { z } from 'zod';

import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { WhatsappMessenger, type WhatsappMedia } from '../../domain/whatsapp-messenger';
import { readWhatsappMessengerConfig, type WhatsappMessengerConfig } from './whatsapp.config';

const GRAPH_URL = 'https://graph.facebook.com';
const MAX_TEXT_LENGTH = 4096;
const MAX_MEDIA_BYTES = 5_000_000;
const SECURE_URL_PREFIX = 'https://';

const mediaLocationSchema = z.object({
  url: z.string().min(1),
  mime_type: z.string().min(1),
  file_size: z.number().optional(),
});

type MediaLocation = {
  url: string;
  mediaType: string;
};

const hasUsableMediaSize = (byteLength: number) => byteLength > 0 && byteLength <= MAX_MEDIA_BYTES;

@Injectable()
export class WhatsappCloudMessenger extends WhatsappMessenger {
  private readonly config: WhatsappMessengerConfig | null;
  private readonly resilience: ResiliencePolicy;

  constructor(
    private readonly logger: Logger,
    resilience: ResilienceService,
    configService: ConfigService,
  ) {
    super();
    this.config = readWhatsappMessengerConfig(configService);
    this.resilience = resilience.preset('whatsapp');
  }

  async send(phone: string, text: string): Promise<void> {
    const config = this.config;
    if (!config) {
      this.logger.warn({ phone }, 'whatsapp.messenger_not_configured');
      return;
    }

    await this.resilience.execute(
      async ({ signal }) => {
        const response = await fetch(`${GRAPH_URL}/${config.graphVersion}/${config.phoneNumberId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: phone,
            type: 'text',
            text: { body: text.slice(0, MAX_TEXT_LENGTH), preview_url: false },
          }),
          signal,
        });

        if (!response.ok) {
          throw new Error(`WhatsApp send failed with ${response.status}: ${await response.text()}`);
        }
      },
      { source: 'WhatsappCloudMessenger.send' },
    );
  }

  async downloadMedia(mediaId: string): Promise<WhatsappMedia | null> {
    const config = this.config;
    if (!config) {
      this.logger.warn({}, 'whatsapp.messenger_not_configured');
      return null;
    }

    try {
      const location = await this.resilience.execute(
        ({ signal }) => this.fetchMediaLocation(config, mediaId, signal),
        { source: 'WhatsappCloudMessenger.downloadMedia.location' },
      );
      if (!location) {
        return null;
      }

      return await this.resilience.execute(
        ({ signal }) => this.fetchMediaFile(config, location, signal),
        { source: 'WhatsappCloudMessenger.downloadMedia.file' },
      );
    } catch (error) {
      this.logger.warn({ err: error }, 'whatsapp.media_download_failed');
      return null;
    }
  }

  private async fetchMediaLocation(
    config: WhatsappMessengerConfig,
    mediaId: string,
    signal: AbortSignal,
  ): Promise<MediaLocation | null> {
    const response = await fetch(`${GRAPH_URL}/${config.graphVersion}/${encodeURIComponent(mediaId)}`, {
      headers: { Authorization: `Bearer ${config.accessToken}` },
      signal,
    });
    if (!response.ok) {
      return null;
    }

    const parsed = mediaLocationSchema.safeParse(await response.json());
    if (!parsed.success) {
      return null;
    }

    const { url, mime_type: mimeType, file_size: announcedBytes } = parsed.data;
    const isAnnouncedTooLarge = (announcedBytes ?? 0) > MAX_MEDIA_BYTES;
    if (isAnnouncedTooLarge || !url.startsWith(SECURE_URL_PREFIX)) {
      return null;
    }

    return { url, mediaType: mimeType.split(';')[0].trim() };
  }

  private async fetchMediaFile(
    config: WhatsappMessengerConfig,
    location: MediaLocation,
    signal: AbortSignal,
  ): Promise<WhatsappMedia | null> {
    const response = await fetch(location.url, {
      headers: { Authorization: `Bearer ${config.accessToken}` },
      signal,
    });
    if (!response.ok) {
      return null;
    }

    const data = new Uint8Array(await response.arrayBuffer());
    return hasUsableMediaSize(data.byteLength) ? { data, mediaType: location.mediaType } : null;
  }
}
