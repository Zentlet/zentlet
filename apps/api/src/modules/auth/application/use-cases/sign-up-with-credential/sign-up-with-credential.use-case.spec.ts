import { describe, expect, it, vi } from 'vitest';
import {
  EmailAlreadyRegisteredError,
  LegalConsentRequiredError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { InMemoryUserRepository } from '../../../../users/infrastructure/in-memory-user.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import { buildFakeOnboarding } from '../../services/new-user-onboarding.fake';
import { SignUpWithCredentialUseCase } from './sign-up-with-credential.use-case';

function buildUseCase() {
  const userRepository = new InMemoryUserRepository();
  const accountRepository = new InMemoryAccountRepository();
  const passwordHasher = new NodePasswordHasher();
  const onboarding = buildFakeOnboarding(userRepository);
  const useCase = new SignUpWithCredentialUseCase(
    userRepository,
    accountRepository,
    passwordHasher,
    onboarding.service,
  );
  return {
    useCase,
    userRepository,
    accountRepository,
    passwordHasher,
    onboarding,
  };
}

describe('SignUpWithCredentialUseCase', () => {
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

  it('hashes the submitted password before rejecting an already-registered email, so the rejection is not measurably faster than a real sign-up', async () => {
    const { useCase, passwordHasher } = buildUseCase();
    await useCase.execute({
      email: 'taken@example.com',
      password: 'first-password',
      name: 'First',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    const hash = vi.spyOn(passwordHasher, 'hash');

    await expect(
      useCase.execute({
        email: 'taken@example.com',
        password: 'second-password',
        name: 'Second',
        acceptedLegalVersion: LEGAL_VERSION,
      }),
    ).rejects.toThrow(EmailAlreadyRegisteredError);

    expect(hash).toHaveBeenCalledWith('second-password');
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

  describe('onboarding the new account', () => {
    const input = {
      email: 'new-user@example.com',
      password: 'super-secret',
      name: 'New User',
      acceptedLegalVersion: LEGAL_VERSION,
    };

    it('records the acceptance of the terms and the privacy policy for that version', async () => {
      const { useCase, onboarding } = buildUseCase();

      const { user } = await useCase.execute(input);

      expect(onboarding.legalConsents.rows).toEqual([
        { userId: user.id, document: 'terms', version: LEGAL_VERSION },
        { userId: user.id, document: 'privacy', version: LEGAL_VERSION },
      ]);
    });

    it('creates the private list', async () => {
      const { useCase, onboarding } = buildUseCase();

      const { user } = await useCase.execute(input);

      expect(onboarding.privateLists.created).toEqual([user.id]);
    });

    it('does not keep the account when its consent cannot be recorded', async () => {
      const { useCase, userRepository, onboarding } = buildUseCase();
      onboarding.legalConsents.failWith = new Error('database down');

      await expect(useCase.execute(input)).rejects.toThrow('database down');

      expect(await userRepository.findByEmail(input.email)).toBeNull();
    });

    it('still signs up when the private list cannot be created, it is made on first use', async () => {
      const { useCase, userRepository, onboarding } = buildUseCase();
      onboarding.privateLists.failWith = new Error('list down');

      await useCase.execute(input);

      expect(await userRepository.findByEmail(input.email)).not.toBeNull();
    });
  });

  describe('a sign-up that fails after the user was created', () => {
    it('removes the user so the email is not left blocked', async () => {
      const { useCase, userRepository, accountRepository } = buildUseCase();
      accountRepository.create = async () => {
        throw new Error('database down');
      };

      await expect(
        useCase.execute({
          email: 'new-user@example.com',
          password: 'super-secret',
          name: 'New User',
          acceptedLegalVersion: LEGAL_VERSION,
        }),
      ).rejects.toThrow('database down');

      expect(
        await userRepository.findByEmail('new-user@example.com'),
      ).toBeNull();
    });
  });
});
