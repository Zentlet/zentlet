import Foundation
import ZentletCore

public protocol HTTPTransport: Sendable {
    func data(for request: URLRequest) async throws -> (Data, URLResponse)
}

extension URLSession: HTTPTransport {}

/// Thin URLSession wrapper: base URL, JSON, Bearer token and one error mapping for every endpoint.
/// Renews the access token shortly before it expires, and once more when the API answers 401.
public final class APIClient: Sendable {
    static let refreshPath = "/auth/token/refresh"
    private static let refreshMargin: TimeInterval = 30

    private let configuration: NetworkConfiguration
    private let transport: HTTPTransport
    private let clock: @Sendable () -> Date
    let credentials: SessionCredentials

    public init(
        configuration: NetworkConfiguration, tokenStore: TokenStore, transport: HTTPTransport = URLSession.shared,
        clock: @escaping @Sendable () -> Date = { .now }
    ) {
        self.configuration = configuration
        self.credentials = SessionCredentials(store: tokenStore)
        self.transport = transport
        self.clock = clock
    }

    /// Exchanges a sign-in response for stored tokens.
    func store(_ response: TokenResponseDTO) async throws {
        try await credentials.save(response.tokens(issuedAt: clock()))
    }

    public func send<Response: Decodable>(_ endpoint: Endpoint, as type: Response.Type = Response.self) async throws -> Response {
        let (data, _) = try await perform(endpoint)
        do {
            return try JSONCoding.decoder.decode(Response.self, from: data)
        } catch {
            throw AppError.decoding(String(describing: error))
        }
    }

    public func send(_ endpoint: Endpoint) async throws {
        _ = try await perform(endpoint)
    }

    /// multipart/form-data upload.
    func sendMultipart<Response: Decodable>(path: String, fields: [String: String], file: (name: String, fileName: String, mimeType: String, data: Data), as type: Response.Type) async throws -> Response {
        let boundary = "zentlet-\(UUID().uuidString)"
        var body = Data()
        for (name, value) in fields {
            body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n".utf8))
        }
        body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(file.name)\"; filename=\"\(file.fileName)\"\r\nContent-Type: \(file.mimeType)\r\n\r\n".utf8))
        body.append(file.data)
        body.append(Data("\r\n--\(boundary)--\r\n".utf8))
        var endpoint = Endpoint(method: .post, path: path, body: body)
        endpoint.headers["Content-Type"] = "multipart/form-data; boundary=\(boundary)"
        return try await send(endpoint, as: type)
    }

    /// Raw body, for file downloads.
    func download(_ endpoint: Endpoint) async throws -> (Data, HTTPURLResponse) {
        try await perform(endpoint)
    }

    private func perform(_ endpoint: Endpoint) async throws -> (Data, HTTPURLResponse) {
        guard endpoint.requiresAuthentication, var tokens = try await credentials.current() else {
            return try await execute(endpoint, accessToken: nil)
        }
        if tokens.accessTokenExpiresAt.timeIntervalSince(clock()) < Self.refreshMargin {
            guard let renewed = try await credentials.renewed(replacing: tokens.accessToken, using: { [self] refreshToken in try await self.refresh(refreshToken) }) else {
                throw AppError.unauthorized
            }
            tokens = renewed
        }
        do {
            return try await execute(endpoint, accessToken: tokens.accessToken)
        } catch AppError.unauthorized {
            guard let renewed = try await credentials.renewed(replacing: tokens.accessToken, using: { [self] refreshToken in try await self.refresh(refreshToken) }) else {
                throw AppError.unauthorized
            }
            return try await execute(endpoint, accessToken: renewed.accessToken)
        }
    }

    private func refresh(_ refreshToken: String) async throws -> SessionTokens {
        var endpoint = try Endpoint.send(.post, Self.refreshPath, body: ["refreshToken": refreshToken])
        endpoint.requiresAuthentication = false
        let (data, _) = try await execute(endpoint, accessToken: nil)
        do {
            return try JSONCoding.decoder.decode(TokenPairDTO.self, from: data).tokens(issuedAt: clock())
        } catch {
            throw AppError.decoding(String(describing: error))
        }
    }

    private func execute(_ endpoint: Endpoint, accessToken: String?) async throws -> (Data, HTTPURLResponse) {
        let request = try makeRequest(for: endpoint, accessToken: accessToken)
        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await transport.data(for: request)
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw AppError.network(error.localizedDescription)
        }

        guard let http = response as? HTTPURLResponse else { throw AppError.network("Invalid response") }
        guard (200..<300).contains(http.statusCode) else {
            let body = try? JSONCoding.decoder.decode(APIErrorBody.self, from: data)
            throw APIErrorMapping.error(status: http.statusCode, message: body?.message, code: body?.code ?? body?.errorCode)
        }
        return (data, http)
    }

    private func makeRequest(for endpoint: Endpoint, accessToken: String?) throws -> URLRequest {
        var components = URLComponents(url: configuration.baseURL.appending(path: endpoint.path), resolvingAgainstBaseURL: false)
        if !endpoint.query.isEmpty { components?.queryItems = endpoint.query }
        guard let url = components?.url else { throw AppError.network("Invalid URL: \(endpoint.path)") }

        var request = URLRequest(url: url, timeoutInterval: configuration.timeout)
        request.httpMethod = endpoint.method.rawValue
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body = endpoint.body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        for (name, value) in endpoint.headers { request.setValue(value, forHTTPHeaderField: name) }
        if let accessToken {
            request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        }
        return request
    }
}

struct APIErrorBody: Decodable {
    let message: String?
    let code: String?
    let errorCode: String?
}

/// The web API answers `{ message }` with a human text, not a code. This table turns the documented
/// (status, message) pairs of `*.http-errors.ts` back into the shared `ErrorCode`s.
enum APIErrorMapping {
    private static let codes: [String: String] = [
        "Category id already in use": ErrorCode.idTaken,
        "Transaction id already in use": ErrorCode.idTaken,
        "List id already in use": ErrorCode.idTaken,
        "Category limit reached": ErrorCode.limitReached,
        "Category has transactions": ErrorCode.hasTransactions,
        "Category not found": ErrorCode.categoryNotFound,
        "Transaction not found": ErrorCode.transactionNotFound,
        "List currency differs from your account currency": ErrorCode.currencyMismatch,
        "Invite is invalid or expired": ErrorCode.inviteInvalid,
        "Member not found": ErrorCode.memberNotFound,
        "The owner cannot leave the list": ErrorCode.ownerCannotLeave,
        "Invalid cursor": "invalid_cursor",
        "Budget id already in use": ErrorCode.idTaken,
        "List not found": ErrorCode.listNotFound,
        "Category already has a budget in this list": ErrorCode.categoryHasBudget,
        "alerts: must be below the budget limit": ErrorCode.alertAboveLimit,
        "Invalid period start": ErrorCode.invalidPeriodStart,
        "Limit before budget start": ErrorCode.limitBeforeStart,
        "One-time budget has a single period": ErrorCode.singlePeriod,
        "Too many invite emails": ErrorCode.tooManyInviteEmails,
        "The invite email could not be sent": ErrorCode.emailFailed,
        "WhatsApp is not available": ErrorCode.featureUnavailable,
        "WhatsApp is not linked": ErrorCode.featureUnavailable,
        "Email import is not configured": ErrorCode.featureUnavailable,
        "Inbox item not found": ErrorCode.notFound,
        "Sender not found": ErrorCode.notFound,
        "Invalid sender": ErrorCode.emailInvalid,
        "Already subscribed": ErrorCode.alreadySubscribed,
        "Checkout in progress": ErrorCode.checkoutInProgress,
    ]

    /// `code` (our controllers) or `errorCode` (the authentication package) of the auth routes.
    private static let authCodes: [String: String] = [
        "INVALID_CREDENTIALS": ErrorCode.invalidCredentials,
        "EMAIL_NOT_VERIFIED": ErrorCode.emailNotVerified,
        "LEGAL_CONSENT_REQUIRED": ErrorCode.legalConsentRequired,
        "INVALID_PASSWORD": ErrorCode.invalidPassword,
        "SESSION_EXPIRED": ErrorCode.signInAgainRequired,
        "RATE_LIMITED": ErrorCode.tooManyAttempts,
        "mfa_required": ErrorCode.mfaRequired,
        "signup_disabled": ErrorCode.appleAccountNotFound,
        "account_not_linked": ErrorCode.appleAccountNotLinked,
        "email_not_verified": ErrorCode.appleEmailNotVerified,
    ]

    static func error(status: Int, message: String?, code authCode: String? = nil) -> AppError {
        let code = message.flatMap { codes[$0] }
        if code == nil, let authCode, let mapped = authCodes[authCode] { return .validation(mapped) }
        switch status {
        case 401: return .unauthorized
        case 403: return .forbidden
        case 404 where code == ErrorCode.memberNotFound: return .validation(ErrorCode.memberNotFound)
        case 404 where code == ErrorCode.featureUnavailable: return .validation(ErrorCode.featureUnavailable)
        case 404: return .notFound
        case 409, 410: return .conflict(code ?? "conflict")
        case 429 where code == ErrorCode.tooManyInviteEmails: return .validation(ErrorCode.tooManyInviteEmails)
        case 502 where code == ErrorCode.emailFailed: return .validation(ErrorCode.emailFailed)
        case 503 where code == ErrorCode.featureUnavailable: return .validation(ErrorCode.featureUnavailable)
        case 400, 422: return .validation(code ?? "invalid_request", code == nil ? message : nil)
        default: return .server(status: status, message: message)
        }
    }
}
