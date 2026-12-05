import { describe, expect, it } from 'vitest';
import { NodePasswordHasher } from './node-password-hasher';

describe('NodePasswordHasher', () => {
  it('hashes a password and verifies it successfully', async () => {
    const hasher = new NodePasswordHasher();

    const hash = await hasher.hash('correct-password');

    expect(await hasher.verify(hash, 'correct-password')).toBe(true);
  });

  it('fails verification for a wrong password', async () => {
    const hasher = new NodePasswordHasher();
    const hash = await hasher.hash('correct-password');

    expect(await hasher.verify(hash, 'wrong-password')).toBe(false);
  });

  it('fails verification for a malformed hash instead of throwing', async () => {
    const hasher = new NodePasswordHasher();

    await expect(
      hasher.verify('not-a-valid-hash', 'any-password'),
    ).resolves.toBe(false);
  });

  it('produces different salts for the same password', async () => {
    const hasher = new NodePasswordHasher();

    const firstHash = await hasher.hash('same-password');
    const secondHash = await hasher.hash('same-password');

    expect(firstHash).not.toBe(secondHash);
  });
});

describe('NodePasswordHasher cost upgrades', () => {
  const weakCost = { N: 1024, r: 8, p: 1 };

  it('does not ask to rehash a hash made with the current cost', async () => {
    const hasher = new NodePasswordHasher();

    expect(hasher.needsRehash(await hasher.hash('password'))).toBe(false);
  });

  it('asks to rehash a hash made with a weaker cost and still verifies it', async () => {
    const weakHash = await new NodePasswordHasher(weakCost).hash('password');
    const hasher = new NodePasswordHasher();

    expect(hasher.needsRehash(weakHash)).toBe(true);
    expect(await hasher.verify(weakHash, 'password')).toBe(true);
  });

  it('verifies legacy salt:key hashes', async () => {
    const hasher = new NodePasswordHasher();
    const [, , , , salt, key] = (await hasher.hash('password')).split('$');

    expect(await hasher.verify(`${salt}:${key}`, 'password')).toBe(true);
    expect(hasher.needsRehash(`${salt}:${key}`)).toBe(false);
  });
});
