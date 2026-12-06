export abstract class CaptchaVerifier {
  abstract readonly isEnabled: boolean;
  abstract verify(
    token: string | undefined,
    remoteIp: string | undefined,
  ): Promise<boolean>;
}
