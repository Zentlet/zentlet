import { Logger } from '../logger/logger';

export type BackgroundTask = () => Promise<unknown>;

export abstract class BackgroundRunner {
  abstract run(task: BackgroundTask): void;
}

export class InProcessBackgroundRunner extends BackgroundRunner {
  constructor(private readonly logger: Logger) {
    super();
  }

  run(task: BackgroundTask): void {
    setImmediate(() => {
      task().catch((error: unknown) => this.logger.error({ err: error }, 'background.task_failed'));
    });
  }
}
