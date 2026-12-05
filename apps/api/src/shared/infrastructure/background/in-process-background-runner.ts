import { Logger } from '../logger/logger';
import { BackgroundRunner, type BackgroundTask } from './background-runner';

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
