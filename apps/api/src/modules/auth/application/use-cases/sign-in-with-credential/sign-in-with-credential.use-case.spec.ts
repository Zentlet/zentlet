import { describe, expect, it } from 'vitest';
import {
  EmailNotVerifiedError,
  InvalidCredentialsError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/consent/legal-consent';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { InMemoryUserRepository } from '../../../../user/infrastructure/in-memory-user.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import { buildFakeOnboarding } from '../../services/new-user-onboarding.fake';
import { SignUpWithCredentialUseCase } from '../sign-up-with-credential/sign-up-with-credential.use-case';
import { SignInWithCredentialUseCase } from './sign-in-with-credential.use-case';

function buildUseCases() {
  const userRepository = new InMemoryUserRepository();
  const accountRepository = new InMemoryAccountRepository();
  const passwordHasher = new NodePasswordHasher();
  const signUp = new SignUpWithCredentialUseCase(
    userRepository,
    accountRepository,
    passwordHasher,
    buildFakeOnboarding(userRepository).service,
  );
  const signIn = new SignInWithCredentialUseCase(
    userRepository,
    accountRepository,
    passwordHasher,
  );
  return { signUp, signIn, accountRepository, passwordHasher };
}

describe('SignInWithCredentialUseCase', () => {
  it('signs in an existing user with the correct password', async () => {
    const { signUp, signIn } = buildUseCases();
    const { user } = await signUp.execute({
      email: 'existing@example.com',
      password: 'correct-password',
      name: 'Existing User',
      acceptedLegalVersion: LEGAL_VERSION,
    });

    const result = await signIn.execute({
      email: 'existing@example.com',
      password: 'correct-password',
    });

    expect(result.user.id).toBe(user.id);
  });

  it('rejects sign-in for an unknown email', async () => {
    const { signIn } = buildUseCases();

    await expect(
      signIn.execute({
        email: 'missing@example.com',
        password: 'any-password',
      }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('rejects sign-in for a wrong password', async () => {
    const { signUp, signIn } = buildUseCases();
    await signUp.execute({
      email: 'existing@example.com',
      password: 'correct-password',
      name: 'Existing User',
      acceptedLegalVersion: LEGAL_VERSION,
    });

    await expect(
      signIn.execute({
        email: 'existing@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  describe('when verified email is required', () => {
    it('rejects a user whose email is not verified, carrying the user so a new link can be sent', async () => {
      const { signUp, signIn } = buildUseCases();
      const { user } = await signUp.execute({
        email: 'unverified@example.com',
        password: 'correct-password',
        name: 'Unverified',
        acceptedLegalVersion: LEGAL_VERSION,
      });

      const attempt = signIn.execute({
        email: 'unverified@example.com',
        password: 'correct-password',
        requireVerifiedEmail: true,
      });

      await expect(attempt).rejects.toThrow(EmailNotVerifiedError);
      await expect(attempt).rejects.toMatchObject({ user: { id: user.id } });
    });

    it('still reports invalid credentials, not the verification state, for a wrong password', async () => {
      const { signUp, signIn } = buildUseCases();
      await signUp.execute({
        email: 'unverified@example.com',
        password: 'correct-password',
        name: 'Unverified',
        acceptedLegalVersion: LEGAL_VERSION,
      });

      await expect(
        signIn.execute({
          email: 'unverified@example.com',
          password: 'wrong-password',
          requireVerifiedEmail: true,
        }),
      ).rejects.toThrow(InvalidCredentialsError);
    });

    it('lets an unverified user in when verification is not required', async () => {
      const { signUp, signIn } = buildUseCases();
      await signUp.execute({
        email: 'unverified@example.com',
        password: 'correct-password',
        name: 'Unverified',
        acceptedLegalVersion: LEGAL_VERSION,
      });

      const result = await signIn.execute({
        email: 'unverified@example.com',
        password: 'correct-password',
      });

      expect(result.user.emailVerified).toBe(false);
    });
  });

  describe('timing', () => {
    class CountingHasher extends NodePasswordHasher {
      verifyCalls = 0;
      async verify(hash: string, password: string) {
        this.verifyCalls += 1;
        return super.verify(hash, password);
      }
    }

    it('still checks a password hash for an unknown email, so the response time does not reveal it', async () => {
      const hasher = new CountingHasher();
      const signIn = new SignInWithCredentialUseCase(
        new InMemoryUserRepository(),
        new InMemoryAccountRepository(),
        hasher,
      );

      await expect(
        signIn.execute({
          email: 'ghost@example.com',
          password: 'any-password',
        }),
      ).rejects.toThrow(InvalidCredentialsError);

      expect(hasher.verifyCalls).toBe(1);
    });

    it('still checks a password hash for a user that has no password', async () => {
      const hasher = new CountingHasher();
      const userRepository = new InMemoryUserRepository();
      const now = new Date();
      await userRepository.create({
        id: 'apple-user',
        email: 'apple@example.com',
        name: 'Apple',
        emailVerified: true,
        image: null,
        createdAt: now,
        updatedAt: now,
      });
      const signIn = new SignInWithCredentialUseCase(
        userRepository,
        new InMemoryAccountRepository(),
        hasher,
      );

      await expect(
        signIn.execute({
          email: 'apple@example.com',
          password: 'any-password',
        }),
      ).rejects.toThrow(InvalidCredentialsError);

      expect(hasher.verifyCalls).toBe(1);
    });
  });

  it('replaces an outdated password hash after a successful sign-in', async () => {
    const { signUp, signIn, accountRepository, passwordHasher } =
      buildUseCases();
    const { user } = await signUp.execute({
      email: 'upgrade@example.com',
      password: 'correct-password',
      name: 'Upgrade User',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    const weakHash = await new NodePasswordHasher({
      N: 1024,
      r: 8,
      p: 1,
    }).hash('correct-password');
    await accountRepository.setCredentialPassword(user.id, weakHash);

    await signIn.execute({
      email: 'upgrade@example.com',
      password: 'correct-password',
    });

    const stored = (await accountRepository.findCredentialByUserId(user.id))
      ?.password as string;
    expect(stored).not.toBe(weakHash);
    expect(passwordHasher.needsRehash(stored)).toBe(false);
    expect(await passwordHasher.verify(stored, 'correct-password')).toBe(true);
  });

  it('keeps the stored hash when the password is wrong', async () => {
    const { signUp, signIn, accountRepository } = buildUseCases();
    const { user } = await signUp.execute({
      email: 'keep@example.com',
      password: 'correct-password',
      name: 'Keep User',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    const weakHash = await new NodePasswordHasher({
      N: 1024,
      r: 8,
      p: 1,
    }).hash('correct-password');
    await accountRepository.setCredentialPassword(user.id, weakHash);

    await expect(
      signIn.execute({ email: 'keep@example.com', password: 'wrong-password' }),
    ).rejects.toThrow(InvalidCredentialsError);

    expect(
      (await accountRepository.findCredentialByUserId(user.id))?.password,
    ).toBe(weakHash);
  });

  it('does not overwrite a password that was changed while the hash was being upgraded', async () => {
    const { signUp, accountRepository } = buildUseCases();
    const { user } = await signUp.execute({
      email: 'race@example.com',
      password: 'correct-password',
      name: 'Race User',
      acceptedLegalVersion: LEGAL_VERSION,
    });
    const staleHash = (await accountRepository.findCredentialByUserId(user.id))
      ?.password as string;
    await accountRepository.setCredentialPassword(user.id, 'hash-from-a-reset');

    const upgraded = await accountRepository.upgradeCredentialHash(
      user.id,
      staleHash,
      'hash-from-the-upgrade',
    );

    expect(upgraded).toBe(false);
    expect(
      (await accountRepository.findCredentialByUserId(user.id))?.password,
    ).toBe('hash-from-a-reset');
  });
});
