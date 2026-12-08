import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { generateMovementId } from './movement-id';

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function appsWebMovementId(messageId: string, index: number) {
  const bytes = createHash('sha256').update(`whatsapp:${messageId}:${index}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

describe('generateMovementId', () => {
  it('is a stable uuid per message and position', () => {
    expect(generateMovementId('wamid.1', 0)).toBe(generateMovementId('wamid.1', 0));
    expect(generateMovementId('wamid.1', 0)).not.toBe(generateMovementId('wamid.1', 1));
    expect(generateMovementId('wamid.1', 0)).not.toBe(generateMovementId('wamid.2', 0));
    expect(generateMovementId('wamid.1', 0)).toMatch(UUID_SHAPE);
  });

  it('derives the same id apps/web derives, so a movement recorded by either backend is undone by the other', () => {
    expect(generateMovementId('wamid.HBgL', 1)).toBe(appsWebMovementId('wamid.HBgL', 1));
  });
});
