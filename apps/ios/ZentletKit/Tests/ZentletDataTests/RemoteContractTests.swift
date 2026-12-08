import Foundation
import Testing
import ZentletCore
@testable import ZentletData

private let categoryId = UUID(uuidString: "6F9619FF-8B86-D011-B42D-00C04FC964FF")!
private let listId = UUID(uuidString: "A1B2C3D4-E5F6-4A5B-8C9D-0E1F2A3B4C5D")!
private let today = CalendarDay(iso: "2026-12-08")!

private func signedInClient(_ transport: ScriptedTransport) async throws -> APIClient {
    let store = InMemoryTokenStore()
    let client = APIClient(
        configuration: NetworkConfiguration(baseURL: URL(string: "https://api.example.com")!),
        tokenStore: store, transport: transport, clock: { .now }
    )
    try await client.credentials.save(
        SessionTokens(accessToken: "access", refreshToken: "refresh", accessTokenExpiresAt: .now.addingTimeInterval(900))
    )
    return client
}

private func json(_ body: some Encodable) throws -> [String: Any] {
    let data = try JSONCoding.encoder.encode(body)
    return try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
}

struct RemoteContractTests {
    @Test func pathIdsAreSentInLowercase() async throws {
        let transport = ScriptedTransport([
            .init(method: "DELETE", path: "/api/category/\(categoryId.apiValue)", status: 204, body: ""),
        ])
        let categories = RemoteCategoryRepository(client: try await signedInClient(transport))

        try await categories.delete(id: categoryId)

        #expect(transport.requests.first?.url?.path == "/api/category/6f9619ff-8b86-d011-b42d-00c04fc964ff")
    }

    @Test func bodyIdsAreSentInLowercase() throws {
        let draft = TransactionDraft(type: .expense, amount: 12.5, categoryId: categoryId, transactionDate: today)

        let body = try json(TransactionBodyDTO(id: listId, draft, listId: listId))

        #expect(body["id"] as? String == listId.apiValue)
        #expect(body["categoryId"] as? String == "6f9619ff-8b86-d011-b42d-00c04fc964ff")
        #expect(body["listId"] as? String == listId.apiValue)
        let assign = try json(AssignBodyDTO(transactionIds: [categoryId]))
        #expect(assign["transactionIds"] as? [String] == [categoryId.apiValue])
    }

    @Test func clearedTransactionReferenceIsSentAsNull() throws {
        let draft = TransactionDraft(type: .expense, amount: 12.5, categoryId: categoryId, transactionDate: today, reference: nil)

        let body = try json(TransactionBodyDTO(id: nil, draft, listId: nil))

        #expect(body["reference"] is NSNull)
        #expect(body["id"] == nil)
        #expect(body["listId"] == nil)
        #expect(body["recurrence"] == nil)
    }

    @Test func clearedCategoryDescriptionIsSentAsNull() throws {
        let body = try json(CategoryBodyDTO(id: nil, CategoryDraft(name: "Food", icon: "🍔", color: "orange", description: nil)))

        #expect(body["description"] is NSNull)
        #expect(body["id"] == nil)
    }

    @Test func clearedListDescriptionIsSentAsNull() throws {
        let body = try json(ListBodyDTO(id: nil, ListDraft(name: "Home", icon: "🏠", color: "blue", description: nil)))

        #expect(body["description"] is NSNull)
        #expect(body["id"] == nil)
    }

    @Test func planPriceArrivesInCents() throws {
        let summary = """
        {"plan":"pro","features":[],"status":null,"trialEndsAt":null,"currentPeriodEnd":null,"isTrialEligible":true,\
        "hasPendingCheckout":false,"price":{"amount":1490,"currency":"PEN","interval":"month"}}
        """

        let billing = try JSONCoding.decoder.decode(BillingSummaryDTO.self, from: Data(summary.utf8)).domain

        #expect(billing.price == Decimal(string: "14.9"))
    }

    @Test func gmailConnectOpensTheServerWithATicketFromTheSignedInApp() async throws {
        let transport = ScriptedTransport([
            .init(method: "POST", path: "/api/inbox/gmail/connect-ticket", status: 200, body: #"{"ticket":"payload.signature"}"#),
        ])
        let inbox = RemoteInboxRepository(
            client: try await signedInClient(transport),
            configuration: NetworkConfiguration(baseURL: URL(string: "https://api.example.com")!), session: RemoteSession()
        )

        let url = try await inbox.gmailConnectURL()

        #expect(url.absoluteString == "https://api.example.com/api/inbox/gmail/connect?ticket=payload.signature")
        #expect(transport.requests.first?.value(forHTTPHeaderField: "Authorization") == "Bearer access")
    }

    @Test func gmailGrantIsRedeemedWithTheAppSession() async throws {
        let transport = ScriptedTransport([
            .init(method: "POST", path: "/api/inbox/gmail/connect-complete", status: 200, body: #"{"result":"taken"}"#),
        ])
        let inbox = RemoteInboxRepository(
            client: try await signedInClient(transport),
            configuration: NetworkConfiguration(baseURL: URL(string: "https://api.example.com")!), session: RemoteSession()
        )

        let result = try await inbox.completeGmailConnect(grant: "payload.signature")

        #expect(result == .taken)
        let sent = try #require(transport.requests.first)
        #expect(sent.value(forHTTPHeaderField: "Authorization") == "Bearer access")
        let body = try #require(try JSONSerialization.jsonObject(with: sent.httpBody ?? Data()) as? [String: String])
        #expect(body == ["grant": "payload.signature"])
    }

    @Test func receiptKeepsOnlyACategoryThatWasSent() throws {
        let food = ZentletCore.Category(id: categoryId, name: "Food", icon: "🍔", color: "orange", description: nil, createdAt: .now)
        let scan = { (categoryId: String) in
            """
            {"ok":true,"extraction":{"isReceipt":true,"amount":12.5,"currency":"PEN","date":"2026-12-08","summary":"Lunch",\
            "description":"Lunch","categoryId":"\(categoryId)","type":"expense"}}
            """
        }

        let invented = try JSONCoding.decoder.decode(ReceiptScanDTO.self, from: Data(scan("groceries").utf8))
        let sent = try JSONCoding.decoder.decode(ReceiptScanDTO.self, from: Data(scan(categoryId.apiValue).utf8))

        #expect(invented.extraction?.categoryId(among: [food]) == nil)
        #expect(sent.extraction?.categoryId(among: [food]) == categoryId)
    }
}
