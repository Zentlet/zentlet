import Foundation

/// Error codes shared with the web API, so local and remote sources fail the same way.
public enum ErrorCode {
    public static let notFound = "not_found"
    public static let idTaken = "id_taken"
    public static let limitReached = "limit_reached"
    public static let hasTransactions = "has_transactions"
    public static let categoryNotFound = "category_not_found"
    public static let transactionNotFound = "transaction_not_found"
    public static let currencyMismatch = "currency_mismatch"
    public static let inviteInvalid = "invite_invalid"
    public static let memberNotFound = "member_not_found"
    public static let ownerCannotLeave = "owner_cannot_leave"
    public static let invalidCredentials = "invalid_credentials"
    public static let invalidPassword = "invalid_password"
    public static let emailNotVerified = "email_not_verified"
    public static let emailVerificationRequired = "email_verification_required"
    public static let mfaRequired = "mfa_required"
    public static let invalidMfaCode = "invalid_mfa_code"
    public static let signInAgainRequired = "sign_in_again_required"
    public static let tooManyAttempts = "too_many_attempts"
    public static let appleAccountNotFound = "apple_account_not_found"
    public static let appleAccountNotLinked = "apple_account_not_linked"
    public static let appleEmailNotVerified = "apple_email_not_verified"
    public static let emailTaken = "email_taken"
    public static let legalConsentRequired = "LEGAL_CONSENT_REQUIRED"
    public static let nameRequired = "name_required"
    public static let nameTooLong = "name_too_long"
    public static let descriptionTooLong = "description_too_long"
    public static let referenceTooLong = "reference_too_long"
    public static let iconInvalid = "icon_invalid"
    public static let colorInvalid = "color_invalid"
    public static let amountInvalid = "amount_invalid"
    public static let emailInvalid = "email_invalid"
    public static let passwordTooShort = "password_too_short"
    public static let passwordTooLong = "password_too_long"
    public static let timezoneInvalid = "timezone_invalid"
    public static let listNotFound = "list_not_found"
    public static let categoryHasBudget = "category_has_budget"
    public static let alertAboveLimit = "alert_above_limit"
    public static let alertsInvalid = "alerts_invalid"
    public static let invalidPeriodStart = "invalid_period_start"
    public static let limitBeforeStart = "limit_before_start"
    public static let singlePeriod = "single_period"
    public static let tooManyInviteEmails = "too_many_invite_emails"
    public static let emailFailed = "email_failed"
    public static let featureUnavailable = "feature_unavailable"
    public static let alreadySubscribed = "already_subscribed"
    public static let checkoutInProgress = "checkout_in_progress"
}

public enum ValidationMessages {
    public static func text(for code: String) -> String {
        switch code {
        case ErrorCode.notFound: String(localized: "The item no longer exists.")
        case ErrorCode.idTaken: String(localized: "This item already exists.")
        case ErrorCode.limitReached: String(localized: "Category limit reached.")
        case ErrorCode.hasTransactions: String(localized: "This category has transactions. Move or delete them first.")
        case ErrorCode.categoryNotFound: String(localized: "Choose a valid category.")
        case ErrorCode.transactionNotFound: String(localized: "Some transactions are not yours or no longer exist.")
        case ErrorCode.currencyMismatch: String(localized: "This list uses a different currency than your account.")
        case ErrorCode.inviteInvalid: String(localized: "This invite has expired or is no longer valid.")
        case ErrorCode.memberNotFound: String(localized: "This person is no longer a member.")
        case ErrorCode.ownerCannotLeave: String(localized: "The owner can't leave the list.")
        case ErrorCode.invalidCredentials: String(localized: "Incorrect email or password.")
        case ErrorCode.invalidPassword: String(localized: "Incorrect password.")
        case ErrorCode.emailNotVerified: String(localized: "Verify your email first. We sent you a new link.")
        case ErrorCode.emailVerificationRequired: String(localized: "Check your email to verify your account, then sign in.")
        case ErrorCode.mfaRequired: String(localized: "Enter the code from your authenticator app.")
        case ErrorCode.invalidMfaCode: String(localized: "That code is not valid. Try again.")
        case ErrorCode.signInAgainRequired: String(localized: "For your security, sign in again and retry.")
        case ErrorCode.tooManyAttempts: String(localized: "Too many attempts. Wait a minute and try again.")
        case ErrorCode.appleAccountNotFound: String(localized: "There is no account for this Apple ID yet. Switch to Sign up to create one.")
        case ErrorCode.appleAccountNotLinked: String(localized: "An account with this email already exists. Sign in with your password.")
        case ErrorCode.appleEmailNotVerified: String(localized: "Your Apple ID email is not verified.")
        case ErrorCode.emailTaken: String(localized: "An account with this email already exists.")
        case ErrorCode.legalConsentRequired: String(localized: "You must accept the terms to create an account.")
        case ErrorCode.nameRequired: String(localized: "Enter a name.")
        case ErrorCode.nameTooLong: String(localized: "The name is too long.")
        case ErrorCode.descriptionTooLong: String(localized: "The description is too long.")
        case ErrorCode.referenceTooLong: String(localized: "The reference is too long.")
        case ErrorCode.iconInvalid: String(localized: "Choose an icon.")
        case ErrorCode.colorInvalid: String(localized: "Choose a color.")
        case ErrorCode.amountInvalid: String(localized: "Enter an amount greater than zero with up to two decimals.")
        case ErrorCode.emailInvalid: String(localized: "Enter a valid email.")
        case ErrorCode.passwordTooShort: String(localized: "The password must have at least 8 characters.")
        case ErrorCode.passwordTooLong: String(localized: "The password is too long.")
        case ErrorCode.timezoneInvalid: String(localized: "Choose a valid time zone.")
        case ErrorCode.listNotFound: String(localized: "You can't add budgets to this list.")
        case ErrorCode.categoryHasBudget: String(localized: "This category already has a budget in this list.")
        case ErrorCode.alertAboveLimit: String(localized: "Alerts must be below the budget limit.")
        case ErrorCode.alertsInvalid: String(localized: "Use up to 5 different alerts; percentages between 1 and 99.")
        case ErrorCode.invalidPeriodStart: String(localized: "The date must be the start of a period.")
        case ErrorCode.limitBeforeStart: String(localized: "The limit can't start before the budget.")
        case ErrorCode.singlePeriod: String(localized: "A one-time budget has a single period.")
        case ErrorCode.tooManyInviteEmails: String(localized: "You've sent too many invite emails today.")
        case ErrorCode.emailFailed: String(localized: "The invite email couldn't be sent.")
        case ErrorCode.featureUnavailable: String(localized: "This feature isn't available right now.")
        case ErrorCode.alreadySubscribed: String(localized: "You're already subscribed.")
        case ErrorCode.checkoutInProgress: String(localized: "A payment is already in progress.")
        default: String(localized: "Check the data and try again.")
        }
    }
}
