# Zentlet iOS

Native SwiftUI client (iOS 18+). Local-first: the app runs entirely on SwiftData today, and a REST layer is ready to replace it with a single configuration change.

## Layout

```text
apps/ios/
├── zentlet/                  App target: SwiftUI only
│   ├── Application/          App entry, AppConfiguration (data source switch), root navigation
│   ├── Core/DesignSystem/    Tokens (spacing, radius, palette, type) and shared components
│   ├── Features/             Authentication, Onboarding, Dashboard, Transactions, Categories, Budgets,
│   │                         SharedLists, Notifications, Settings
│   └── Localizable.xcstrings English keys with Spanish translations
└── ZentletKit/               Local Swift package (testable on macOS with `swift test`)
    ├── ZentletCore           Domain models, business rules, repository protocols, ViewModels.
    │                         Never imports SwiftData or URLSession.
    └── ZentletData           SwiftData store + local repositories, URLSession API client +
                              remote repositories, Keychain, DependencyContainer.
```

Views import `ZentletCore` only. The module boundary is what guarantees ViewModels can't touch SwiftData.

## Switching the data source

`zentlet/Application/AppConfiguration.swift`:

```swift
dataSourceMode: .local   // SwiftData on device
dataSourceMode: .remote  // REST API at `network.baseURL` (default in Debug and Release)
```

`DependencyContainer.make(dataSourceMode:network:)` builds every repository for that mode and returns `AppDependencies` (protocols only). Nothing else changes.

## Where business rules live

| Rule | Where |
| --- | --- |
| Input limits (names, amounts, descriptions, emails) | `ZentletCore/Rules/Drafts.swift` — run before either source is called |
| List permissions, currency match, private-list fallback, invite validity, hand-over successor | `ZentletCore/Rules/ListPolicy.swift` |
| Summaries, per-member breakdown, home headline and category strip (with budget bars) | `ZentletCore/Rules/Calculations.swift` |
| Budget periods, limits over time, progress, alert rules and notice dedupe | `ZentletCore/Domain/Budget.swift` |
| Recurring schedule (weekly / month-based, day clamped to month end) | `ZentletCore/Domain/Recurring.swift` |
| Authorization and persistence in local mode | `ZentletData/Local/*` (acts as the "server" and calls the policies above) |
| Authorization in remote mode | The server; remote repositories only map DTOs |

Money is `Decimal` rounded to cents; days are `CalendarDay` (`YYYY-MM-DD`), ranges are `from` inclusive / `to` exclusive, as on the web.

## Local mode

- Accounts are development accounts stored on the device (salted PBKDF2-SHA256, never plain text). The session id is kept in the Keychain.
- Several accounts can exist on one device, so shared lists can be tested end to end: create an invite as the owner, sign out, sign in as someone else, and join with the code.
- Expense splitting or debts between members don't exist in the web product, so they aren't here either. Lists show a per-member breakdown of what each person recorded.

## Remote mode: what the server must provide

The remote repositories follow `apps/api` field for field. Ids go out in lowercase (`UUID.apiValue`), because the API matches them case-sensitively, and fields a user can clear are sent as `null`. The API needs:

1. **Native auth (done in `apps/api`).** The app signs in with the token flow of `@nestjs/authentication`: `POST /auth/token` (email and password, plus `secondFactor: { code }` when the account has an authenticator), `POST /auth/token/sign-up`, `POST /auth/apple/token`. Each returns a 15-minute access token and a single-use refresh token. `APIClient` keeps both in one Keychain item, sends `Authorization: Bearer`, renews 30 seconds before expiry and once more on a 401 (one refresh at a time, because a reused refresh token signs every device of that sign-in out), and `RemoteAuthRepository` reads the account from `GET /me`. Sign-out calls `POST /auth/token/revoke`; account deletion is `DELETE /me`. The API needs `JWT_SECRET` (at least 32 characters) and the `refresh_token` tables migrated.
   Two-step verification: when the API answers `mfa_required`, `SessionViewModel` keeps the attempt in `pendingSecondFactor` and `SecondFactorView` asks for the authenticator code, then retries the same sign-in with it. Recovery codes are only accepted on the web for now.
   Sign in with Apple (remote mode only): the button sends Apple's identity token and the raw nonce to `POST /auth/apple/token`, with `x-legal-consent` only when the terms were accepted on the Sign up screen. The `zentlet` target already carries the capability (`zentlet/zentlet.entitlements`); set `APPLE_BUNDLE_ID=whisk.zentlet` on the API.
2. **No captcha for native.** The token routes skip Turnstile and rely on the same per-IP and per-email rate limits as the web routes.
3. **Legal consent.** Sign-up sends `x-legal-consent: 2026-09-26`. Keep `RemoteAuthRepository.legalVersion` in sync with `LEGAL_VERSION` in `apps/api`, or expose the version from the API.
4. **Error codes.** Most errors are `{ message }` with human text, which `APIErrorMapping` maps back to codes. The auth routes also send a machine `code` (or `errorCode` from the authentication package), mapped in `APIErrorMapping.authCodes`.
5. **Base URL.** `AppConfiguration` uses `http://localhost:3001` in Debug. Set the production API URL in its Release branch before building for TestFlight: with `nil`, remote mode refuses to start.


### Contract notes

- `GET /api/transaction` and `/summary` return only the caller's own transactions, and the payload has no author. The client fills in the signed-in user.
- `GET /api/account/preferences` may return `null`. The client treats that as the defaults (es, PEN, America/Lima).
- `PATCH /api/list/:id` returns 204, so the client reads the list again.
- List members come without email or join date.
- The invite token is returned only by `POST /api/list/:id/invites`. The web shares `/admin/list/invite/:token`. The app shares the raw code, which is pasted into "Join with a code".

## Local stand-ins for server jobs

- Recurring movements: the web creates due occurrences with a cron. Local mode does it when the app starts or returns to the foreground (`RecurringRepository.materializeDue`). Remote mode leaves it to the server.
- Budget notices and list notices (`list.joined`, `list.owned`) are stored locally and shown in the bell on Home.
- Export: local mode writes a CSV with the same columns as the web workbook's movements sheet; remote mode downloads the server's .xlsx.

## Invite links

`MainTabView` handles `…/list/invite/<token>` and `zentlet://invite/<token>`. For these links to open the app, the project still needs Associated Domains or a URL type.

## Server features

| Feature | Local mode | Remote mode |
| --- | --- | --- |
| Dictation ("ayer gasté 35 en almuerzo") | Apple Speech + `VoiceParser`, a port of the web rules (`parse-voice.ts`, `lib/voice/*`) | Same, on the device |
| Category suggestion while typing | Rules (`DescriptionHints`, synonyms) | `POST /api/ai/category-suggestion` (**to be created**) |
| Icon and color ideas | Keyword table | `POST /api/ai/category-styles` (**to be created**) |
| Receipt scan | Vision text recognition + `ReceiptTextParser` | `POST /api/ai/receipt`, multipart (**to be created**) |
| Bank emails (forwarding, Gmail) | Unavailable | `/api/inbox/**` (existing) |
| WhatsApp linking | Unavailable | `/api/whatsapp/connection` (existing) |
| Subscription | Free plan | `/api/billing/{me,checkout,sync,cancel}` (existing) |
| Email invites | Unavailable | `POST /api/list/:id/invites/email` (existing) |

**AI routes.** `RemoteAIRepository` calls `POST /api/ai/category-suggestion`, `/api/ai/category-styles` and `/api/ai/receipt` (multipart). A receipt category is kept only when it is one of the categories sent. On a 404 it falls back to the on-device assistant.

**Gmail.** The browser sheet has no API session, so the app first gets a two-minute ticket with its token (`POST /api/inbox/gmail/connect-ticket`), then opens `/api/inbox/gmail/connect?ticket=…` in `ASWebAuthenticationSession`. After Google, the server redirects to `zentlet://gmail?grant=<grant>` (or `?gmail=<result>` when it stopped early), which the sheet catches; no Associated Domains are needed. The app redeems the grant with its own token at `POST /api/inbox/gmail/connect-complete`, and the API links Gmail only when that token belongs to the account that asked for the ticket, so a ticket or link sent to someone else cannot link their Gmail to another account.

**Subscriptions and the App Store.** Apple requires In-App Purchase for digital subscriptions sold inside an iOS app (guideline 3.1.1), so linking to Mercado Pago checkout risks App Review rejection. Checkout is behind `AppConfiguration.allowsExternalCheckout` (off). The screen shows plan status and lets users cancel. Options: add StoreKit In-App Purchase, or keep purchases on the web.

**Permissions.** Camera, microphone and speech recognition usage strings are set in the target build settings.

## Still open

- Legal pages and cookie consent screens.
- Associated Domains for invite links.
