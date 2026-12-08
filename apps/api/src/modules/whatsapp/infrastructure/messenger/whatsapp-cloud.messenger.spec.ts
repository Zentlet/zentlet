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
