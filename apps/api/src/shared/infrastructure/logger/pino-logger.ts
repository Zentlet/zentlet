import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import pino, { type DestinationStream, type LevelWithSilent } from 'pino';
import appConfig from '../../../config/app/app.config';
import { Logger, type LogContext } from './logger';

const REDACT_PATHS = [
  'password',
  'email',
  'name',
  'description',
  'amount',
  'reference',
  'token',
  'authorization',
  'cookie',
  'headers.cookie',
  'headers.authorization',
].flatMap((path) => [path, `*.${path}`]);

function resolveLevel(config: ConfigType<typeof appConfig>): LevelWithSilent {
  const isDev = config.nodeEnv !== 'production';
  const level = config.logLevel;
  if (level && (level === 'silent' || level in pino.levels.values)) return level as LevelWithSilent;
  return isDev ? 'debug' : 'info';
}

const devStream: DestinationStream = {
  write(line: string) {
    const { level, msg, time, err, ...context } = JSON.parse(line);
    const extra = Object.keys(context).length ? ` ${JSON.stringify(context)}` : '';
    const stack = err?.stack ? `\n${err.stack}` : '';
    process.stdout.write(`${time} ${String(level).toUpperCase().padEnd(5)} ${msg}${extra}${stack}\n`);
  },
};

@Injectable()
export class PinoLogger extends Logger {
  private readonly instance: pino.Logger;

  constructor(@Inject(appConfig.KEY) config: ConfigType<typeof appConfig>) {
    super();
    const isDev = config.nodeEnv !== 'production';
    const options: pino.LoggerOptions = {
      level: resolveLevel(config),
      base: null,
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      redact: { paths: REDACT_PATHS, censor: '[Redacted]' },
    };
    this.instance = isDev ? pino(options, devStream) : pino(options);
  }

  debug(context: LogContext, message: string): void {
    this.instance.debug(context, message);
  }

  info(context: LogContext, message: string): void {
    this.instance.info(context, message);
  }

  warn(context: LogContext, message: string): void {
    this.instance.warn(context, message);
  }

  error(context: LogContext, message: string): void {
    this.instance.error(context, message);
  }
}
