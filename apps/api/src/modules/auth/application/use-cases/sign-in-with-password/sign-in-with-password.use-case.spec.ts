import { describe, expect, it } from 'vitest';
import {
  EmailNotVerifiedError,
  InvalidCredentialsError,
} from '../../../domain/auth.errors';
import { LEGAL_VERSION } from '../../../domain/legal-consent';
import { InMemoryAccountRepository } from '../../../infrastructure/account/in-memory-account.repository';
import { InMemoryUserRepository } from '../../../../users/infrastructure/user/in-memory-user.repository';
import { NodePasswordHasher } from '../../../infrastructure/credentials/node-password-hasher';
import { buildFakeOnboarding } from '../../services/new-user-onboarding.fake';
import { SignUpWithCredentialUseCase } from '../sign-up-with-credential/sign-up-with-credential.use-case';
import { SignInWithPasswordUseCase } from './sign-in-with-password.use-case';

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
  const signIn = new SignInWithPasswordUseCase(
    userRepository,
    accountRepository,
    passwordHasher,
  );
  return { signUp, signIn };
}

describe('SignInWithPasswordUseCase', () => {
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
      const signIn = new SignInWithPasswordUseCase(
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
      const signIn = new SignInWithPasswordUseCase(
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
});
