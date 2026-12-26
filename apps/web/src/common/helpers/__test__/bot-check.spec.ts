import { expect, it, vi } from 'vitest';
import { CHECK_REQUIRED } from '@kataar/shared';
import { withBotCheck } from '@/common/helpers/bot-check';
import { ApiError, NetworkError } from '@/common/services/api';

const NEEDED = { siteKey: 'site', script: 'https://example.test/api.js' };
const asksForIt = () => new ApiError(422, CHECK_REQUIRED, 'x', NEEDED);

it('asks nobody to solve anything as long as the API does not', async () => {
  const solve = vi.fn<() => Promise<string>>();
  expect(await withBotCheck(async (check) => ['held', check], solve)).toEqual(['held', undefined]);
  await expect(
    withBotCheck(() => Promise.reject(new NetworkError(true)), solve),
  ).rejects.toBeInstanceOf(NetworkError);
  await expect(
    withBotCheck(() => Promise.reject(new ApiError(409, 'hold.sold_out', 'x')), solve),
  ).rejects.toMatchObject({ code: 'hold.sold_out' });
  expect(solve).not.toHaveBeenCalled();
});

it('sends the same thing once more with the solved check', async () => {
  const send = vi.fn<(check?: string) => Promise<string>>(async (check) => {
    if (!check) {
      throw asksForIt();
    }
    return `held with ${check}`;
  });
  const solve = vi.fn<() => Promise<string>>(async () => 'a token');
  expect(await withBotCheck(send, solve)).toBe('held with a token');
  expect(solve).toHaveBeenCalledExactlyOnceWith(NEEDED);
});

it('stops when the check is not solved, or solved and still refused', async () => {
  const send = vi.fn<() => Promise<never>>(() => Promise.reject(asksForIt()));
  await expect(
    withBotCheck(send, () => Promise.reject(new ApiError(422, 'shield.check_failed', 'x'))),
  ).rejects.toMatchObject({ code: 'shield.check_failed' });
  expect(send).toHaveBeenCalledTimes(1);
  await expect(withBotCheck(send, async () => 'a token')).rejects.toMatchObject({
    code: CHECK_REQUIRED,
  });
  expect(send).toHaveBeenCalledTimes(3);
});
