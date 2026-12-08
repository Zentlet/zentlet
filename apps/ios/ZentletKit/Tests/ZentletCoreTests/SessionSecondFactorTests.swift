import Foundation
import Testing
@testable import ZentletCore

/// An account with an authenticator app: sign-in is refused until the right code comes with it.
private final class AuthenticatorAccount: AuthRepository, @unchecked Sendable {
    let user = User(id: "aB3xK9mQ2pL7vR4tN8wY1zC6dF0gH5jS", name: "Ana", email: "ana@example.com", createdAt: .now)
    let validCode = "123456"
    private(set) var codesSent: [String?] = []

    func currentUser() async throws -> User? { nil }

    func signIn(email: String, password: String, secondFactorCode: String?) async throws -> User {
        try check(secondFactorCode)
    }

    func signInWithApple(_ credential: AppleCredential, secondFactorCode: String?) async throws -> User {
        try check(secondFactorCode)
    }

    func signUp(_ draft: SignUpDraft) async throws -> User { user }
    func signOut() async throws {}
    func completeOnboarding() async throws {}
    func deleteAccount(password: String) async throws {}

    private func check(_ code: String?) throws -> User {
        codesSent.append(code)
        guard let code else { throw AppError.validation(ErrorCode.mfaRequired) }
        guard code == validCode else { throw AppError.validation(ErrorCode.invalidMfaCode) }
        return user
    }
}

private struct FixedPreferences: PreferenceRepository {
    func fetch() async throws -> UserPreference { UserPreference() }
    func update(_ preference: UserPreference) async throws -> UserPreference { preference }
}

@MainActor
struct SessionSecondFactorTests {
    @Test func asksForTheCodeInsteadOfShowingAnError() async {
        let session = SessionViewModel(auth: AuthenticatorAccount(), preferences: FixedPreferences())

        await session.signIn(email: "ana@example.com", password: "secret-pass")

        #expect(session.pendingSecondFactor == .password(email: "ana@example.com", password: "secret-pass"))
        #expect(session.errorMessage == nil)
        #expect(session.state == .restoring)
    }

    @Test func retriesTheSameSignInWithTheCode() async {
        let account = AuthenticatorAccount()
        let session = SessionViewModel(auth: account, preferences: FixedPreferences())
        await session.signIn(email: "ana@example.com", password: "secret-pass")

        await session.submitSecondFactor(code: " 123456 ")

        #expect(session.state == .signedIn(account.user))
        #expect(session.pendingSecondFactor == nil)
        #expect(account.codesSent == [nil, "123456"])
    }

    @Test func keepsAskingAfterAWrongCode() async {
        let session = SessionViewModel(auth: AuthenticatorAccount(), preferences: FixedPreferences())
        await session.signIn(email: "ana@example.com", password: "secret-pass")

        await session.submitSecondFactor(code: "000000")

        #expect(session.pendingSecondFactor != nil)
        #expect(session.errorMessage == ValidationMessages.text(for: ErrorCode.invalidMfaCode))
    }

    @Test func appleSignInAlsoAsksForTheCode() async {
        let session = SessionViewModel(auth: AuthenticatorAccount(), preferences: FixedPreferences())
        let credential = AppleCredential(identityToken: "token", rawNonce: "nonce-value", name: nil, acceptedLegalTerms: false)

        await session.signInWithApple(credential)

        #expect(session.pendingSecondFactor == .apple(credential))
    }
}
