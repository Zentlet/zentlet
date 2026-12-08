import Foundation
import ZentletCore

/// The API's token pair for this device. Kept as one Keychain item so the two tokens never drift apart.
public struct SessionTokens: Codable, Equatable, Sendable {
    public let accessToken: String
    public let refreshToken: String
    public let accessTokenExpiresAt: Date
}

/// Owns the tokens and serializes refreshes. A refresh token is single use: two concurrent refreshes with the
/// same token look like a stolen token to the API, which then signs every device of that sign-in out.
actor SessionCredentials {
    typealias Refresh = @Sendable (_ refreshToken: String) async throws -> SessionTokens

    private let store: TokenStore
    private var inFlightRefresh: Task<SessionTokens?, Error>?

    init(store: TokenStore) {
        self.store = store
    }

    func current() throws -> SessionTokens? {
        guard let stored = try store.readToken(), let data = stored.data(using: .utf8) else { return nil }
        guard let tokens = try? JSONCoding.decoder.decode(SessionTokens.self, from: data) else {
            try store.deleteToken()
            return nil
        }
        return tokens
    }

    func save(_ tokens: SessionTokens) throws {
        let data = try JSONCoding.encoder.encode(tokens)
        try store.saveToken(String(decoding: data, as: UTF8.self))
    }

    func clear() throws {
        inFlightRefresh?.cancel()
        inFlightRefresh = nil
        try store.deleteToken()
    }

    /// Renews the tokens once for every caller that saw `staleAccessToken` fail. Returns nil when the API refused
    /// the refresh token (signed out elsewhere, expired, reused): the tokens are then forgotten.
    func renewed(replacing staleAccessToken: String, using refresh: @escaping Refresh) async throws -> SessionTokens? {
        if let inFlightRefresh { return try await inFlightRefresh.value }
        guard let tokens = try current() else { return nil }
        if tokens.accessToken != staleAccessToken { return tokens }

        let task = Task<SessionTokens?, Error> {
            do {
                return try await refresh(tokens.refreshToken)
            } catch AppError.unauthorized {
                return nil
            }
        }
        inFlightRefresh = task

        let outcome: SessionTokens?
        do {
            outcome = try await task.value
        } catch {
            if inFlightRefresh == task { inFlightRefresh = nil }
            throw error
        }
        guard inFlightRefresh == task else { return nil }
        inFlightRefresh = nil

        guard let renewed = outcome else {
            try store.deleteToken()
            return nil
        }
        try save(renewed)
        return renewed
    }
}
