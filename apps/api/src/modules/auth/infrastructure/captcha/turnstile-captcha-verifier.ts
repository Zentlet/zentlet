import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import appConfig from '../../../../config/app/app.config';
import turnstileConfig from '../../../../config/turnstile/turnstile.config';
import { Logger } from '../../../../shared/infrastructure/logger/logger';
import { CaptchaVerifier } from '../../domain/captcha-verifier';

const SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 5000;

@Injectable()
export class TurnstileCaptchaVerifier
  extends CaptchaVerifier
  implements OnModuleInit
{
  constructor(
    @Inject(turnstileConfig.KEY)
    private readonly config: ConfigType<typeof turnstileConfig>,
    @Inject(appConfig.KEY)
    private readonly app: ConfigType<typeof appConfig>,
    private readonly logger: Logger,
  ) {
    super();
  }

  onModuleInit(): void {
    if (!this.isEnabled && this.app.nodeEnv === 'production') {
      throw new Error(
        'TURNSTILE_SECRET_KEY is not set: refusing to start in production with bot/abuse protection disabled',
      );
    }
  }

  get isEnabled(): boolean {
    return Boolean(this.config.secretKey);
  }

  async verify(
    token: string | undefined,
    remoteIp: string | undefined,
  ): Promise<boolean> {
    if (!this.config.secretKey || !token) {
      return false;
    }
    const body = new URLSearchParams({
      secret: this.config.secretKey,
      response: token,
    });
    if (remoteIp) {
      body.set('remoteip', remoteIp);
    }
    try {
      const response = await fetch(SITEVERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        return false;
      }
      const result = (await response.json()) as { success?: boolean };
      return result.success === true;
    } catch (error) {
      this.logger.error({ err: error }, 'captcha.verify_failed');
      return false;
    }
  }
}
