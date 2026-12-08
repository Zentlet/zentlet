import SwiftUI
import ZentletCore

/// Asks for the authenticator app code after the API answered that the account has two-step verification.
struct SecondFactorView: View {
    @Environment(SessionViewModel.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var code = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        @Bindable var session = session
        NavigationStack {
            Form {
                Section {
                    TextField("Code", text: $code)
                        .textContentType(.oneTimeCode)
                        .keyboardType(.numberPad)
                        .focused($isFocused)
                } footer: {
                    Text("Enter the code from your authenticator app.")
                }

                Section {
                    PrimaryButton(title: "Verify", isLoading: session.isWorking) {
                        Task { await session.submitSecondFactor(code: code) }
                    }
                    .disabled(code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Two-step verification")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
            .errorAlert($session.errorMessage)
            .onAppear { isFocused = true }
        }
    }
}
