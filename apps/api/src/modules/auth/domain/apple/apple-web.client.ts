export type AppleAuthorizationRequest = {
  state: string;
  hashedNonce: string;
};

export abstract class AppleWebClient {
  abstract authorizationUrl(request: AppleAuthorizationRequest): string;
  abstract exchangeCode(code: string): Promise<string>;
}
