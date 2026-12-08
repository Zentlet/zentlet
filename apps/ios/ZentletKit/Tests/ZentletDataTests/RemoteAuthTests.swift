import Foundation
import Testing
import ZentletCore
@testable import ZentletData

/// Answers each request with the first scripted reply whose method and path match, and records what was sent.
final class ScriptedTransport: HTTPTransport, @unchecked Sendable {
    struct Reply {
        let method: String
        let path: String
        let status: Int
        let body: String
    }

    private let lock = NSLock()
    private var replies: [Reply]
    private(set) var requests: [URLRequest] = []

    init(_ replies: [Reply]) {
        self.replies = replies
    }

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        let reply: Reply = try lock.withLock {
            requests.append(request)
            guard let index = replies.firstIndex(where: { $0.method == request.httpMethod && $0.path == request.url?.path }) else {
                throw URLError(.unsupportedURL)
            }
            return replies.remove(at: index)
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: reply.status, httpVersion: nil, headerFields: nil)!
        return (Data(reply.body.utf8), response)
    }

    func sent(_ method: String, _ path: String) -> [URLRequest] {
        lock.withLock { requests.filter { $0.httpMethod == method && $0.url?.path == path } }
    }
}

private let userId = "aB3xK9mQ2pL7vR4tN8wY1zC6dF0gH5jS"
private let me = """
{"user":{"id":"\(userId)","name":"Ana","email":"ana@example.com","createdAt":"2026-12-01T10:00:00.000Z"},\
"session":{"expiresAt":"2026-12-08T10:15:00.000Z"},"hasPassword":true,"onboardingCompletedAt":"2026-12-02T10:00:00.000Z"}
"""

private func tokens(_ suffix: String, expiresIn: Int = 900) -> String {
    #"{"accessToken":"access-\#(suffix)","refreshToken":"refresh-\#(suffix)","expiresIn":\#(expiresIn)}"#
}

private func body(_ request: URLRequest) -> [String: Any] {
    (try? JSONSerialization.jsonObject(with: request.httpBody ?? Data())) as? [String: Any] ?? [:]
}

private struct Harness {
    let transport: ScriptedTransport
    let store = InMemoryTokenStore()
    let client: APIClient
    let auth: RemoteAuthRepository

    init(_ replies: [ScriptedTransport.Reply], now: Date = .now) {
        transport = ScriptedTransport(replies)
        client = APIClient(
            configuration: NetworkConfiguration(baseURL: URL(string: "https://api.example.com")!),
            tokenStore: store, transport: transport, clock: { now }
        )
        auth = RemoteAuthRepository(client: client, session: RemoteSession())
    }
}

struct RemoteAuthTests {
    @Test func signInStoresBothTokensAndReadsTheAccountFromMe() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token", status: 200, body: tokens("1")),
            .init(method: "GET", path: "/me", status: 200, body: me),
        ])

        let user = try await device.auth.signIn(email: "ana@example.com", password: "secret-pass")

        #expect(user.id == userId)
        #expect(user.onboardingCompletedAt != nil)
        let stored = try #require(try await device.client.credentials.current())
        #expect(stored.accessToken == "access-1")
        #expect(stored.refreshToken == "refresh-1")
        let meRequest = try #require(device.transport.sent("GET", "/me").first)
        #expect(meRequest.value(forHTTPHeaderField: "Authorization") == "Bearer access-1")
        #expect(device.transport.sent("POST", "/auth/token").first?.value(forHTTPHeaderField: "Authorization") == nil)
    }

    @Test func wrongPasswordIsInvalidCredentials() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token", status: 401, body: #"{"code":"INVALID_CREDENTIALS","message":"Invalid email or password"}"#),
        ])

        await #expect(throws: AppError.validation(ErrorCode.invalidCredentials)) {
            try await device.auth.signIn(email: "ana@example.com", password: "wrong")
        }
        #expect(try await device.client.credentials.current() == nil)
    }

    @Test func accountWithAuthenticatorAsksForTheCode() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token", status: 401, body: #"{"errorCode":"mfa_required","message":"Second factor required"}"#),
        ])

        await #expect(throws: AppError.validation(ErrorCode.mfaRequired)) {
            try await device.auth.signIn(email: "ana@example.com", password: "secret-pass")
        }
    }

    @Test func wrongSecondFactorCodeIsInvalidCode() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token", status: 401, body: #"{"errorCode":"mfa_required","message":"Invalid code"}"#),
        ])

        await #expect(throws: AppError.validation(ErrorCode.invalidMfaCode)) {
            try await device.auth.signIn(email: "ana@example.com", password: "secret-pass", secondFactorCode: "000000")
        }
        let sent = try #require(device.transport.sent("POST", "/auth/token").first)
        #expect((body(sent)["secondFactor"] as? [String: String])?["code"] == "000000")
    }

    @Test func signUpSendsTheLegalConsentAndReportsPendingVerification() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token/sign-up", status: 201, body: #"{"emailVerificationRequired":true}"#),
        ])

        await #expect(throws: AppError.validation(ErrorCode.emailVerificationRequired)) {
            try await device.auth.signUp(SignUpDraft(name: "Ana", email: "ana@example.com", password: "secret-pass", acceptedLegalTerms: true))
        }
        let sent = try #require(device.transport.sent("POST", "/auth/token/sign-up").first)
        #expect(sent.value(forHTTPHeaderField: "x-legal-consent") == RemoteAuthRepository.legalVersion)
    }

    @Test func signUpWithoutVerificationSignsIn() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token/sign-up", status: 201, body: tokens("1")),
            .init(method: "GET", path: "/me", status: 200, body: me),
        ])

        let user = try await device.auth.signUp(SignUpDraft(name: "Ana", email: "ana@example.com", password: "secret-pass", acceptedLegalTerms: true))

        #expect(user.id == userId)
    }

    @Test func renewsTheAccessTokenOnceAndRetriesWhenTheApiAnswers401() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token", status: 200, body: tokens("1")),
            .init(method: "GET", path: "/me", status: 200, body: me),
            .init(method: "GET", path: "/me", status: 401, body: #"{"errorCode":"invalid_token"}"#),
            .init(method: "POST", path: "/auth/token/refresh", status: 200, body: tokens("2")),
            .init(method: "GET", path: "/me", status: 200, body: me),
        ])
        _ = try await device.auth.signIn(email: "ana@example.com", password: "secret-pass")

        let user = try await device.auth.currentUser()

        #expect(user?.id == userId)
        let refresh = try #require(device.transport.sent("POST", "/auth/token/refresh").first)
        #expect(body(refresh)["refreshToken"] as? String == "refresh-1")
        #expect(device.transport.sent("GET", "/me").last?.value(forHTTPHeaderField: "Authorization") == "Bearer access-2")
        #expect(try await device.client.credentials.current()?.refreshToken == "refresh-2")
    }

    @Test func renewsBeforeSendingWhenTheAccessTokenIsAboutToExpire() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token", status: 200, body: tokens("1", expiresIn: 10)),
            .init(method: "POST", path: "/auth/token/refresh", status: 200, body: tokens("2")),
            .init(method: "GET", path: "/me", status: 200, body: me),
        ])

        _ = try await device.auth.signIn(email: "ana@example.com", password: "secret-pass")

        #expect(device.transport.sent("GET", "/me").first?.value(forHTTPHeaderField: "Authorization") == "Bearer access-2")
    }

    @Test func concurrentRequestsShareOneRefresh() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token/refresh", status: 200, body: tokens("2")),
            .init(method: "GET", path: "/me", status: 200, body: me),
            .init(method: "GET", path: "/me", status: 200, body: me),
        ])
        try await device.client.credentials.save(
            SessionTokens(accessToken: "access-1", refreshToken: "refresh-1", accessTokenExpiresAt: .distantPast)
        )

        async let first = device.auth.currentUser()
        async let second = device.auth.currentUser()
        _ = try await (first, second)

        #expect(device.transport.sent("POST", "/auth/token/refresh").count == 1)
    }

    @Test func refusedRefreshSignsOut() async throws {
        let device = Harness([
            .init(method: "GET", path: "/me", status: 401, body: #"{"errorCode":"invalid_token"}"#),
            .init(method: "POST", path: "/auth/token/refresh", status: 401, body: #"{"errorCode":"invalid_grant"}"#),
        ])
        try await device.client.credentials.save(
            SessionTokens(accessToken: "access-1", refreshToken: "refresh-1", accessTokenExpiresAt: .distantFuture)
        )

        #expect(try await device.auth.currentUser() == nil)
        #expect(try await device.client.credentials.current() == nil)
    }

    @Test func signOutRevokesTheRefreshTokenAndForgetsTheTokens() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/token/revoke", status: 204, body: ""),
        ])
        try await device.client.credentials.save(
            SessionTokens(accessToken: "access-1", refreshToken: "refresh-1", accessTokenExpiresAt: .distantFuture)
        )

        try await device.auth.signOut()

        let revoke = try #require(device.transport.sent("POST", "/auth/token/revoke").first)
        #expect(body(revoke)["refreshToken"] as? String == "refresh-1")
        #expect(try await device.client.credentials.current() == nil)
    }

    @Test func deleteAccountCallsDeleteMeWithThePassword() async throws {
        let device = Harness([
            .init(method: "DELETE", path: "/me", status: 204, body: ""),
        ])
        try await device.client.credentials.save(
            SessionTokens(accessToken: "access-1", refreshToken: "refresh-1", accessTokenExpiresAt: .distantFuture)
        )

        try await device.auth.deleteAccount(password: "secret-pass")

        let delete = try #require(device.transport.sent("DELETE", "/me").first)
        #expect(body(delete)["password"] as? String == "secret-pass")
        #expect(delete.value(forHTTPHeaderField: "Authorization") == "Bearer access-1")
        #expect(try await device.client.credentials.current() == nil)
    }

    @Test func staleSessionOnDeleteAsksToSignInAgain() async throws {
        let device = Harness([
            .init(method: "DELETE", path: "/me", status: 400, body: #"{"code":"SESSION_EXPIRED","message":"Sign in again"}"#),
        ])
        try await device.client.credentials.save(
            SessionTokens(accessToken: "access-1", refreshToken: "refresh-1", accessTokenExpiresAt: .distantFuture)
        )

        await #expect(throws: AppError.validation(ErrorCode.signInAgainRequired)) {
            try await device.auth.deleteAccount(password: "secret-pass")
        }
    }

    @Test func appleSignInSendsTheConsentOnlyWhenTheTermsWereAccepted() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/apple/token", status: 200, body: tokens("1")),
            .init(method: "GET", path: "/me", status: 200, body: me),
            .init(method: "POST", path: "/auth/apple/token", status: 200, body: tokens("2")),
            .init(method: "GET", path: "/me", status: 200, body: me),
        ])
        let signUp = AppleCredential(identityToken: "apple-token", rawNonce: "raw-nonce", name: "Ana", acceptedLegalTerms: true)

        _ = try await device.auth.signInWithApple(signUp, secondFactorCode: nil)
        _ = try await device.auth.signInWithApple(
            AppleCredential(identityToken: "apple-token", rawNonce: "raw-nonce", name: nil, acceptedLegalTerms: false), secondFactorCode: nil
        )

        let sent = device.transport.sent("POST", "/auth/apple/token")
        #expect(sent[0].value(forHTTPHeaderField: "x-legal-consent") == RemoteAuthRepository.legalVersion)
        #expect(sent[1].value(forHTTPHeaderField: "x-legal-consent") == nil)
        #expect(body(sent[0])["identityToken"] as? String == "apple-token")
        #expect(body(sent[0])["nonce"] as? String == "raw-nonce")
        #expect(body(sent[0])["name"] as? String == "Ana")
    }

    @Test func unknownAppleIdOnSignInAsksToSignUp() async throws {
        let device = Harness([
            .init(method: "POST", path: "/auth/apple/token", status: 403, body: #"{"code":"signup_disabled","message":"signup_disabled"}"#),
        ])
        let credential = AppleCredential(identityToken: "apple-token", rawNonce: "raw-nonce", name: nil, acceptedLegalTerms: false)

        await #expect(throws: AppError.validation(ErrorCode.appleAccountNotFound)) {
            try await device.auth.signInWithApple(credential, secondFactorCode: nil)
        }
    }
}
