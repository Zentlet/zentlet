import AuthenticationServices
import CryptoKit
import Foundation
import ZentletCore

/// The nonce ties Apple's identity token to this request: Apple signs its SHA-256, the API checks it against the raw value.
enum AppleNonce {
    private static let byteCount = 32

    static func make() -> String {
        var bytes = [UInt8](repeating: 0, count: byteCount)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        precondition(status == errSecSuccess, "Secure random bytes unavailable")
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    static func sha256(_ value: String) -> String {
        SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}

extension AppleCredential {
    /// Apple sends the name only on the first authorization; later sign-ins carry none.
    init?(authorization: ASAuthorization, rawNonce: String, acceptedLegalTerms: Bool) {
        guard let apple = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = apple.identityToken,
              let identityToken = String(data: tokenData, encoding: .utf8)
        else { return nil }
        let name = apple.fullName
            .map { PersonNameComponentsFormatter.localizedString(from: $0, style: .default) }
            .flatMap { $0.isEmpty ? nil : $0 }
        self.init(identityToken: identityToken, rawNonce: rawNonce, name: name, acceptedLegalTerms: acceptedLegalTerms)
    }
}
