import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { TokenCipher } from '../../domain/token-cipher';

// AES-256-GCM for secrets stored in the database, such as Gmail OAuth refresh tokens.
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const VERSION = 'v1';

@Injectable()
export class AesTokenCipher extends TokenCipher {
  constructor(private readonly config: ConfigService) {
    super();
  }

  private encryptionKey(): Buffer | null {
    const secret = this.config.get<string>('TOKEN_ENCRYPTION_KEY')?.trim();
    return secret ? createHash('sha256').update(secret).digest() : null;
  }

  isConfigured(): boolean {
    return this.encryptionKey() !== null;
  }

  seal(plain: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const parts = [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url'));
    return [VERSION, ...parts].join('.');
  }

  open(sealed: string): string {
    const [version, iv, tag, encrypted] = sealed.split('.');
    if (version !== VERSION || !iv || !tag || !encrypted) {
      throw new Error('Unsupported secret format');
    }
    const decipher = createDecipheriv(ALGORITHM, this.requireKey(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
  }

  private requireKey(): Buffer {
    const key = this.encryptionKey();
    if (!key) {
      throw new Error('TOKEN_ENCRYPTION_KEY is not configured');
    }
    return key;
  }
}
