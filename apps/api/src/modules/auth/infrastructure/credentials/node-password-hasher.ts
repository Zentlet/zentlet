import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { PasswordHasher } from '../../domain/credentials/password-hasher';

interface ScryptCost {
  N: number;
  r: number;
  p: number;
}

interface ParsedHash {
  cost: ScryptCost;
  salt: string;
  key: Buffer;
}

const CURRENT_COST: ScryptCost = { N: 16384, r: 16, p: 1 };
const LEGACY_COST: ScryptCost = { N: 16384, r: 16, p: 1 };
const KEY_LENGTH = 64;
const MAX_COST = { N: 2 ** 17, r: 16, p: 4 };
const MAX_SALT_LENGTH = 128;
const MAX_KEY_HEX_LENGTH = 256;
const SALT_BYTES = 16;
const VERSIONED_PREFIX = 'scrypt';
const VERSIONED_PART_COUNT = 6;

function deriveKey(
  password: string,
  salt: string,
  cost: ScryptCost,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      KEY_LENGTH,
      { ...cost, maxmem: 128 * cost.N * cost.r * 2 },
      (error, derivedKey) => {
        if (error) {
          reject(error);
        } else {
          resolve(derivedKey);
        }
      },
    );
  });
}

function parseHash(hash: string): ParsedHash | null {
  const versionedParts = hash.split('$');
  if (versionedParts[0] === VERSIONED_PREFIX) {
    return parseVersionedHash(versionedParts);
  }
  return parseLegacyHash(hash);
}

function parseVersionedHash(parts: string[]): ParsedHash | null {
  if (parts.length !== VERSIONED_PART_COUNT) {
    return null;
  }
  const [, N, r, p, salt, keyHex] = parts;
  const cost = { N: Number(N), r: Number(r), p: Number(p) };
  const isPowerOfTwo = Number.isInteger(Math.log2(cost.N));
  const isWithinBounds =
    cost.N > 1 &&
    isPowerOfTwo &&
    cost.N <= MAX_COST.N &&
    Number.isInteger(cost.r) &&
    cost.r > 0 &&
    cost.r <= MAX_COST.r &&
    Number.isInteger(cost.p) &&
    cost.p > 0 &&
    cost.p <= MAX_COST.p;
  const isWithinLengths =
    Boolean(salt) &&
    Boolean(keyHex) &&
    salt.length <= MAX_SALT_LENGTH &&
    keyHex.length <= MAX_KEY_HEX_LENGTH;
  if (!isWithinBounds || !isWithinLengths) {
    return null;
  }
  return { cost, salt, key: Buffer.from(keyHex, 'hex') };
}

function parseLegacyHash(hash: string): ParsedHash | null {
  const separatorIndex = hash.indexOf(':');
  if (separatorIndex === -1) {
    return null;
  }
  const salt = hash.slice(0, separatorIndex);
  const keyHex = hash.slice(separatorIndex + 1);
  if (!salt || !keyHex) {
    return null;
  }
  return { cost: LEGACY_COST, salt, key: Buffer.from(keyHex, 'hex') };
}

@Injectable()
export class NodePasswordHasher extends PasswordHasher {
  constructor(@Optional() private readonly cost: ScryptCost = CURRENT_COST) {
    super();
  }

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES).toString('hex');
    const key = await deriveKey(password, salt, this.cost);
    const { N, r, p } = this.cost;
    return [VERSIONED_PREFIX, N, r, p, salt, key.toString('hex')].join('$');
  }

  async verify(hash: string, password: string): Promise<boolean> {
    const parsed = parseHash(hash);
    if (!parsed) {
      return false;
    }

    const derivedKey = await deriveKey(password, parsed.salt, parsed.cost);
    if (parsed.key.length !== derivedKey.length) {
      return false;
    }
    return timingSafeEqual(parsed.key, derivedKey);
  }

  needsRehash(hash: string): boolean {
    const parsed = parseHash(hash);
    if (!parsed) {
      return false;
    }
    const { N, r, p } = this.cost;
    return parsed.cost.N !== N || parsed.cost.r !== r || parsed.cost.p !== p;
  }
}
