export type AppleConfig = {
  bundleId: string | undefined;
  web:
    | {
        serviceId: string;
        teamId: string;
        keyId: string;
        privateKey: string;
      }
    | undefined;
};
