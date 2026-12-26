import { expect, it, vi } from 'vitest';
import { logFailure } from '@/common/helpers/log-failure';

it('writes a failure once, however many places hear of it', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('No WebGL');
  logFailure(failure);
  logFailure(failure);
  expect(logged).toHaveBeenCalledExactlyOnceWith(failure);
  logFailure(new Error('No WebGL'));
  logFailure('a word');
  logFailure('a word');
  expect(logged).toHaveBeenCalledTimes(4);
});
