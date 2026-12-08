import Foundation
import ZentletData

enum AppEnvironment: String, Sendable {
    case development
    case production
}

/// Central switch for the data source. `.local` keeps everything on the device with SwiftData.
struct AppConfiguration: Sendable {
    let environment: AppEnvironment
    let dataSourceMode: DataSourceMode
    /// nil until the production API URL is decided; `.remote` refuses to start without it.
    let network: NetworkConfiguration?
    /// Opens the web payment page for subscriptions. Off by default: the App Store requires In-App Purchase
    /// for digital subscriptions sold inside the app (guideline 3.1.1). See README.
    var allowsExternalCheckout = false

    static let current: AppConfiguration = {
        #if DEBUG
        return AppConfiguration(
            environment: .development,
            dataSourceMode: .remote,
            network: NetworkConfiguration(baseURL: URL(string: "http://localhost:3001")!)
        )
        #else
        return AppConfiguration(environment: .production, dataSourceMode: .remote, network: nil)
        #endif
    }()
}
