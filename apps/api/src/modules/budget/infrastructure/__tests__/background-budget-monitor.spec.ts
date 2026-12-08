import { describe, expect, it, vi } from 'vitest';

import { BackgroundRunner, type BackgroundTask } from '../../../../shared/infrastructure/background/background-runner';
import type { Logger } from '../../../../shared/infrastructure/logger/logger';
import type { CheckBudgetUseCase } from '../../application/use-cases/check-budget/check-budget.use-case';
import { BackgroundBudgetMonitor } from '../background-budget-monitor';

class DeferredBackgroundRunner extends BackgroundRunner {
  readonly pending: BackgroundTask[] = [];

  run(task: BackgroundTask): void {
    this.pending.push(task);
  }

  async drain(): Promise<void> {
    for (const task of this.pending.splice(0)) {
      await task();
    }
  }
}

function setup(checkImpl: () => Promise<void> = async () => {}) {
  const runner = new DeferredBackgroundRunner();
  const execute = vi.fn(checkImpl);
  const error = vi.fn();
  const monitor = new BackgroundBudgetMonitor(
    runner,
    { execute } as unknown as CheckBudgetUseCase,
    { error } as unknown as Logger,
  );
  return { runner, execute, error, monitor };
}

describe('BackgroundBudgetMonitor', () => {
  it('runs the budget check in the background, after the caller returns', async () => {
    const { runner, execute, monitor } = setup();

    monitor.scheduleCheck('user-1', 'food');

    expect(execute).not.toHaveBeenCalled();
    await runner.drain();
    expect(execute).toHaveBeenCalledWith({ userId: 'user-1', categoryId: 'food' });
  });

  it('logs a failed check as budget.check_failed instead of failing the task', async () => {
    const failure = new Error('database unavailable');
    const { runner, error, monitor } = setup(async () => {
      throw failure;
    });

    monitor.scheduleCheck('user-1', 'food');

    await expect(runner.drain()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith({ err: failure, userId: 'user-1', categoryId: 'food' }, 'budget.check_failed');
  });
});
