import { describe, expect, it } from 'vitest';
import {
  OAuthEmailNotVerifiedError,
  OAuthLinkRequiresVerifiedEmailError,
  OAuthSignUpDisabledError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/legal-consent';
import type { User } from '../../../../users/domain/user/user';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { InMemoryUserRepository } from '../../../../users/infrastructure/user/in-memory-user.repository';
import { buildFakeOnboarding } from '../../services/new-user-onboarding.fake';
import { ResolveOAuthAccountUseCase } from './resolve-oauth-account.use-case';

function build() {
  const userRepository = new InMemoryUserRepository();
  const accountRepository = new InMemoryAccountRepository();
  const onboarding = buildFakeOnboarding(userRepository);
  const useCase = new ResolveOAuthAccountUseCase(
    userRepository,
    accountRepository,
    onboarding.service,
  );

  const addUser = async (overrides: Partial<User> = {}) => {
    const now = new Date();
    return userRepository.create({
      id: crypto.randomUUID(),
      email: 'customer@example.com',
      name: 'Customer',
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
  };

  return { useCase, userRepository, accountRepository, addUser, onboarding };
}

const profile = {
  provider: 'google',
  subject: 'google-subject-1',
  email: 'customer@example.com',
  emailVerified: true,
  name: 'Customer',
  image: 'https://example.com/me.png',
  allowSignUp: false,
};

describe('ResolveOAuthAccountUseCase', () => {
  describe('a returning identity', () => {
    it('signs in the user the identity is linked to, even if the provider email changed', async () => {
      const { useCase, accountRepository, addUser } = build();
      const user = await addUser();
      await accountRepository.create({
        id: crypto.randomUUID(),
        accountId: profile.subject,
        providerId: 'google',
        userId: user.id,
        password: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await useCase.execute({
        ...profile,
        email: 'changed@example.com',
      });

      expect(result.user.id).toBe(user.id);
    });
  });

  describe('a first visit with an email that already has an account', () => {
    it('links the identity when the local account has a verified email', async () => {
      const { useCase, accountRepository, addUser } = build();
      const user = await addUser({ emailVerified: true });

      const result = await useCase.execute(profile);

      expect(result.user.id).toBe(user.id);
      await expect(
        accountRepository.findByProvider('google', profile.subject),
      ).resolves.toMatchObject({
        userId: user.id,
      });
    });

    it('refuses to link an unverified local account, so a pre-registered stranger cannot share it, and links nothing', async () => {
      const { useCase, accountRepository, addUser } = build();
      await addUser({ emailVerified: false });

      await expect(useCase.execute(profile)).rejects.toThrow(
        OAuthLinkRequiresVerifiedEmailError,
      );

      await expect(
        accountRepository.findByProvider('google', profile.subject),
      ).resolves.toBeNull();
    });

    it('matches the email regardless of case', async () => {
      const { useCase, addUser } = build();
      const user = await addUser();

      const result = await useCase.execute({
        ...profile,
        email: 'Customer@Example.com',
      });

      expect(result.user.id).toBe(user.id);
    });
  });

  describe('a first visit with an unknown email', () => {
    it('refuses to create an account when sign-up is not allowed', async () => {
      const { useCase, userRepository } = build();

      await expect(
        useCase.execute({ ...profile, allowSignUp: false }),
      ).rejects.toThrow(OAuthSignUpDisabledError);

      await expect(
        userRepository.findByEmail(profile.email),
      ).resolves.toBeNull();
    });

    it('creates a verified account linked to the identity when sign-up is allowed', async () => {
      const { useCase, accountRepository } = build();

      const result = await useCase.execute({ ...profile, allowSignUp: true });

      expect(result.user).toMatchObject({
        email: 'customer@example.com',
        name: 'Customer',
        emailVerified: true,
        image: 'https://example.com/me.png',
      });
      await expect(
        accountRepository.findByProvider('google', profile.subject),
      ).resolves.toMatchObject({
        userId: result.user.id,
        password: null,
      });
    });

    it('falls back to the email name when the provider gives none', async () => {
      const { useCase } = build();

      const result = await useCase.execute({
        ...profile,
        name: undefined,
        allowSignUp: true,
      });

      expect(result.user.name).toBe('customer');
    });
  });

  describe('an email the provider did not verify', () => {
    it.each([undefined, ''])(
      'refuses a first visit when the provider email is %j',
      async (email) => {
        const { useCase } = build();

        await expect(
          useCase.execute({ ...profile, email, allowSignUp: true }),
        ).rejects.toThrow(OAuthEmailNotVerifiedError);
      },
    );

    it('refuses a first visit when the provider did not verify the email, so nobody can claim an address they do not own', async () => {
      const { useCase, addUser } = build();
      await addUser();

      await expect(
        useCase.execute({ ...profile, emailVerified: false }),
      ).rejects.toThrow(OAuthEmailNotVerifiedError);
    });
  });

  describe('two first sign-ins of the same identity at once', () => {
    it('lets the loser of the race sign in as the winner instead of failing', async () => {
      const { useCase, userRepository, accountRepository } = build();
      const create = userRepository.create.bind(userRepository);
      userRepository.create = async (user) => {
        await create({ ...user, id: 'winner' });
        await accountRepository.create({
          id: 'winner-account',
          accountId: profile.subject,
          providerId: profile.provider,
          userId: 'winner',
          password: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        throw new Error('unique constraint violated');
      };

      const { user } = await useCase.execute({ ...profile, allowSignUp: true });

      expect(user.id).toBe('winner');
    });

    it('still fails when the error was not caused by a competing sign-up', async () => {
      const { useCase, userRepository } = build();
      userRepository.create = async () => {
        throw new Error('database down');
      };

      await expect(
        useCase.execute({ ...profile, allowSignUp: true }),
      ).rejects.toThrow('database down');
    });
  });

  describe('onboarding a user created by the sign-up', () => {
    it('records the consent for the current legal version and creates the private list', async () => {
      const { useCase, onboarding } = build();

      const { user } = await useCase.execute({ ...profile, allowSignUp: true });

      expect(onboarding.legalConsents.rows.map((row) => row.userId)).toEqual([
        user.id,
        user.id,
      ]);
      expect(onboarding.legalConsents.rows[0]?.version).toBe(LEGAL_VERSION);
      expect(onboarding.privateLists.created).toEqual([user.id]);
    });

    it('does not record anything when an existing user signs in or is linked', async () => {
      const { useCase, addUser, onboarding } = build();
      await addUser();

      await useCase.execute(profile);

      expect(onboarding.legalConsents.rows).toEqual([]);
      expect(onboarding.privateLists.created).toEqual([]);
    });

    it('does not keep the user when the consent cannot be recorded', async () => {
      const { useCase, userRepository, onboarding } = build();
      onboarding.legalConsents.failWith = new Error('database down');

      await expect(
        useCase.execute({ ...profile, allowSignUp: true }),
      ).rejects.toThrow('database down');

      expect(await userRepository.findByEmail(profile.email)).toBeNull();
    });
  });

  describe('a sign-up that fails after the user was created', () => {
    it('removes the user instead of retrying into an account with no consent', async () => {
      const { useCase, userRepository, accountRepository, onboarding } =
        build();
      accountRepository.create = async () => {
        throw new Error('database down');
      };

      await expect(
        useCase.execute({ ...profile, allowSignUp: true }),
      ).rejects.toThrow('database down');

      expect(await userRepository.findByEmail(profile.email)).toBeNull();
      expect(onboarding.legalConsents.rows).toEqual([]);
    });

    it('reports the consent failure even when removing the user fails too', async () => {
      const { useCase, userRepository, onboarding } = build();
      onboarding.legalConsents.failWith = new Error('consent down');
      userRepository.delete = async () => {
        throw new Error('delete down');
      };

      await expect(
        useCase.execute({ ...profile, allowSignUp: true }),
      ).rejects.toThrow('consent down');

      expect(onboarding.logger.errors).toContain('sign_up.discard_failed');
    });
  });
});
