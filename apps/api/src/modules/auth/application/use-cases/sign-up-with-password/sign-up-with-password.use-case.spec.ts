import { describe, expect, it } from 'vitest';
import {
  EmailAlreadyRegisteredError,
  LegalConsentRequiredError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/legal-consent';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { InMemoryUserRepository } from '../../../infrastructure/user/in-memory-user.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import { SignUpWithPasswordUseCase } from './sign-up-with-password.use-case';

function buildUseCase() {
  const userRepository = new InMemoryUserRepository();
  const accountRepository = new InMemoryAccountRepository();
  const passwordHasher = new NodePasswordHasher();
  const useCase = new SignUpWithPasswordUseCase(
    userRepository,
    accountRepository,
    passwordHasher,
  );
  return { useCase, userRepository, accountRepository, passwordHasher };
}

describe('SignUpWithPasswordUseCase', () => {
  it('creates a user and a credential account', async () => {
    const { useCase, accountRepository, passwordHasher } = buildUseCase();

    const result = await useCase.execute({
      email: 'new-user@example.com',
      password: 'super-secret',
      name: 'New User',
      acceptedLegalVersion: LEGAL_VERSION,
    });

    expect(result.user.email).toBe('new-user@example.com');

    const credential = await accountRepository.findCredentialByUserId(
      result.user.id,
    );
    expect(credential?.password).toBeTruthy();
    expect(
      await passwordHasher.verify(credential?.password ?? '', 'super-secret'),
    ).toBe(true);
  });

  it('rejects sign-up when a credential account already exists for the email', async () => {
    const { useCase } = buildUseCase();
    await useCase.execute({
      email: 'taken@example.com',
      password: 'first-password',
      name: 'First',
      acceptedLegalVersion: LEGAL_VERSION,
    });

    await expect(
      useCase.execute({
        email: 'taken@example.com',
        password: 'second-password',
        name: 'Second',
        acceptedLegalVersion: LEGAL_VERSION,
      }),
    ).rejects.toThrow(EmailAlreadyRegisteredError);
  });

  it('rejects sign-up when a user already exists for the email without a credential account (e.g. an Apple-only user), instead of attaching a password to it', async () => {
    const { useCase, userRepository, accountRepository } = buildUseCase();
    const now = new Date();
    const appleOnlyUser = await userRepository.create({
      id: crypto.randomUUID(),
      email: 'apple-only@example.com',
      name: 'Apple Only',
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    });
    await accountRepository.create({
      id: crypto.randomUUID(),
      accountId: 'apple-subject',
      providerId: 'apple',
      userId: appleOnlyUser.id,
      password: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      useCase.execute({
        email: 'apple-only@example.com',
        password: 'attacker-password',
        name: 'Attacker',
        acceptedLegalVersion: LEGAL_VERSION,
      }),
    ).rejects.toThrow(EmailAlreadyRegisteredError);

    await expect(
      accountRepository.findCredentialByUserId(appleOnlyUser.id),
    ).resolves.toBeNull();
  });

  it.each([null, '', '2020-01-01'])(
    'rejects sign-up when the accepted legal version is %j, and creates nothing',
    async (accepted) => {
      const { useCase, userRepository } = buildUseCase();

      await expect(
        useCase.execute({
          email: 'no-consent@example.com',
          password: 'super-secret',
          name: 'No Consent',
          acceptedLegalVersion: accepted,
        }),
      ).rejects.toThrow(LegalConsentRequiredError);

      await expect(
        userRepository.findByEmail('no-consent@example.com'),
      ).resolves.toBeNull();
    },
  );
});
