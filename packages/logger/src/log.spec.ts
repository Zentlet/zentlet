import { describe, expect, it, jest } from '@jest/globals';
import { log } from './index';

describe('@repo/logger', () => {
  it('prints a message', () => {
    const spy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    log('hello');
    expect(spy).toHaveBeenCalledWith('LOGGER: ', 'hello');
    spy.mockRestore();
  });
});
