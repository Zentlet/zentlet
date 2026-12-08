import { ConfigService } from '@nestjs/config';
import type { ResilienceService } from '@nestjs/resilience';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Logger } from '../../../../shared/infrastructure/logger/logger';
import { WhatsappCloudMessenger } from './whatsapp-cloud.messenger';

const ACCESS_TOKEN = 'secret-access-token';
const MEDIA_URL = 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1';

const fetchMock = vi.fn();
const fakeResilience = {
  preset: () => ({
    execute: (operation: (context: { signal: AbortSignal }) => unknown) => operation({ signal: new AbortController().signal }),
  }),
} as unknown as ResilienceService;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const binary = (bytes: number[], status = 200) => new Response(new Uint8Array(bytes), { status });

function buildMessenger(configValues: Record<string, string> = { WHATSAPP_ACCESS_TOKEN: ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID: '123' }) {
  const warn = vi.fn();
  const logger: Logger = { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() };
  const messenger = new WhatsappCloudMessenger(logger, fakeResilience, new ConfigService(configValues));
  return { messenger, warn };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WhatsappCloudMessenger.downloadMedia', () => {
  it('resolves the media location with the access token, downloads the file and drops mime type parameters', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ url: MEDIA_URL, mime_type: 'audio/ogg; codecs=opus', file_size: 3 }))
      .mockResolvedValueOnce(binary([1, 2, 3]));
    const { messenger } = buildMessenger();

    const media = await messenger.downloadMedia('media/1');

    expect(media).toEqual({ data: new Uint8Array([1, 2, 3]), mediaType: 'audio/ogg' });
    const [[locationUrl, locationInit], [fileUrl, fileInit]] = fetchMock.mock.calls as [string, RequestInit][];
    expect(locationUrl).toBe('https://graph.facebook.com/v23.0/media%2F1');
    expect(fileUrl).toBe(MEDIA_URL);
    expect(locationInit.headers).toMatchObject({ Authorization: `Bearer ${ACCESS_TOKEN}` });
    expect(fileInit.headers).toMatchObject({ Authorization: `Bearer ${ACCESS_TOKEN}` });
    expect(locationInit.signal).toBeInstanceOf(AbortSignal);
    expect(fileInit.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns null without downloading when the location fails, is incomplete or announces a file over 5 MB', async () => {
    const { messenger } = buildMessenger();

    fetchMock.mockResolvedValueOnce(json({ error: 'not found' }, 404));
    expect(await messenger.downloadMedia('media-1')).toBeNull();
    fetchMock.mockResolvedValueOnce(json({ mime_type: 'image/jpeg' }));
    expect(await messenger.downloadMedia('media-1')).toBeNull();
    fetchMock.mockResolvedValueOnce(json({ url: MEDIA_URL, mime_type: 'image/jpeg', file_size: 5_000_001 }));
    expect(await messenger.downloadMedia('media-1')).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('never sends the access token to a media location that is not https', async () => {
    fetchMock.mockResolvedValueOnce(json({ url: 'http://example.test/file', mime_type: 'image/jpeg', file_size: 1 }));
    const { messenger } = buildMessenger();

    expect(await messenger.downloadMedia('media-1')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns null when the file download fails, is empty or is larger than 5 MB', async () => {
    const { messenger } = buildMessenger();
    const location = () => json({ url: MEDIA_URL, mime_type: 'image/jpeg' });

    fetchMock.mockResolvedValueOnce(location()).mockResolvedValueOnce(binary([1], 500));
    expect(await messenger.downloadMedia('media-1')).toBeNull();
    fetchMock.mockResolvedValueOnce(location()).mockResolvedValueOnce(binary([]));
    expect(await messenger.downloadMedia('media-1')).toBeNull();
    fetchMock.mockResolvedValueOnce(location()).mockResolvedValueOnce(binary(Array.from({ length: 5_000_001 }, () => 0)));
    expect(await messenger.downloadMedia('media-1')).toBeNull();
  });

  it('returns null and logs a warning that never contains the access token when the request throws', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const { messenger, warn } = buildMessenger();

    expect(await messenger.downloadMedia('media-1')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ err: expect.any(TypeError) }), 'whatsapp.media_download_failed');
    expect(JSON.stringify(warn.mock.calls)).not.toContain(ACCESS_TOKEN);
  });

  it('returns null without calling Meta when WhatsApp is not configured', async () => {
    const { messenger } = buildMessenger({});

    expect(await messenger.downloadMedia('media-1')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const sentPayload = (callIndex = 0) => {
  const [url, init] = fetchMock.mock.calls[callIndex] as [string, RequestInit];
  return { url, init, body: JSON.parse(init.body as string) as Record<string, unknown> };
};

describe('WhatsappCloudMessenger.send', () => {
  it('sends a text reply clipped to 4096 characters without link previews', async () => {
    fetchMock.mockResolvedValueOnce(json({}));
    const { messenger } = buildMessenger();

    await messenger.send('51987654321', { kind: 'text', text: 'x'.repeat(5000) });

    const { url, init, body } = sentPayload();
    expect(url).toBe('https://graph.facebook.com/v23.0/123/messages');
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' });
    expect(body).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '51987654321',
      type: 'text',
      text: { body: `${'x'.repeat(4095)}…`, preview_url: false },
    });
  });

  it('sends reply buttons exactly as apps/web does', async () => {
    fetchMock.mockResolvedValueOnce(json({}));
    const { messenger } = buildMessenger();

    await messenger.send('51987654321', {
      kind: 'buttons',
      text: '✅ Gasto de S/ 25.00 · Comida · hoy',
      buttons: [{ id: 'undo:id-1', title: 'Deshacer este movimiento ahora' }],
    });

    expect(sentPayload().body).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '51987654321',
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: '✅ Gasto de S/ 25.00 · Comida · hoy' },
        action: { buttons: [{ type: 'reply', reply: { id: 'undo:id-1', title: 'Deshacer este movim…' } }] },
      },
    });
  });

  it('sends a category list exactly as apps/web does', async () => {
    fetchMock.mockResolvedValueOnce(json({}));
    const { messenger } = buildMessenger();
    const rows = [{ id: 'cat:food', title: 'Comida' }];

    await messenger.send('51987654321', { kind: 'list', text: '¿En qué categoría?', button: 'Ver categorías', rows });

    expect(sentPayload().body).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '51987654321',
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: '¿En qué categoría?' },
        action: { button: 'Ver categorías', sections: [{ rows }] },
      },
    });
  });

  it('throws when Meta rejects the message', async () => {
    fetchMock.mockResolvedValueOnce(new Response('bad request', { status: 400 }));
    const { messenger } = buildMessenger();

    await expect(messenger.send('51987654321', { kind: 'text', text: 'hola' })).rejects.toThrow('WhatsApp send failed with 400');
  });
});

describe('WhatsappCloudMessenger.markRead', () => {
  it('marks the message as read and shows the typing indicator', async () => {
    fetchMock.mockResolvedValueOnce(json({}));
    const { messenger } = buildMessenger();

    await messenger.markRead('wamid.1');

    expect(sentPayload().body).toEqual({
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: 'wamid.1',
      typing_indicator: { type: 'text' },
    });
  });

  it('only logs a warning when marking as read fails', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const { messenger, warn } = buildMessenger();

    await expect(messenger.markRead('wamid.1')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ err: expect.any(TypeError) }), 'whatsapp.mark_read_failed');
  });
});
