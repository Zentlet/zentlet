export type AppConfig = {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  apiBaseUrl: string | undefined;
  logLevel: string | undefined;
  trustedOrigins: string[];
  appUrl: string;
  trustProxyHops: number;
  totpEncryptionKey: string | undefined;
  jwtSecret: string;
};
