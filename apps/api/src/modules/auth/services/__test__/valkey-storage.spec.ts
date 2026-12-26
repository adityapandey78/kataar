import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createValkeyStorage } from '@/modules/auth/services/auth.js';

const TOKEN = 'aB3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';

describe('what the auth library keeps in Valkey', () => {
  afterEach(() => void vi.restoreAllMocks());

  const lost = createValkeyStorage({
    status: 'ready',
    get: () => Promise.reject(new Error('Connection is closed.')),
  } as unknown as Redis);

  it('says "not here" for a session whose answer got lost, so that Postgres is asked, and keeps the token out of the log', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    expect(await lost.get(TOKEN)).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls)).not.toContain(TOKEN);
  });

  it.each([
    'verification:sign-in-otp-asha@example.test',
    'active-sessions-0199c1de-0000-7000-8000-000000000000',
    'revoked-sessions-before-0199c1de-0000-7000-8000-000000000000',
  ])('does not say it for %s, which is nowhere else', async (key) => {
    await expect(lost.get(key)).rejects.toThrow('Connection is closed.');
  });
});
