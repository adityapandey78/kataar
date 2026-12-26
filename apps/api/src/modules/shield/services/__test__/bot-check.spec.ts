import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { CHECK_REQUIRED } from '@kataar/shared';
import { DomainError, UnavailableError } from '@/common/errors/domain-error.js';
import type { Env } from '@/config/env.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';
import { FakeTurnstile, FAKE_TURNSTILE, solvedCheck } from '@test/fakes/turnstile.js';
import { TestClock } from '@test/support.js';

/** As much of Valkey as the check uses. */
const memory = (status = 'ready') => {
  const kept = new Map<string, Set<string>>();
  const lasts = new Map<string, number>();
  const counts = new Map<string, number>();
  const options = new Map<string, unknown[]>();
  const add = (key: string, value = '1') => kept.set(key, (kept.get(key) ?? new Set()).add(value));
  const reach = <Answer>(answer: () => Answer) =>
    status === 'ready' ? Promise.resolve(answer()) : new Promise<never>(() => {});
  return {
    lasts,
    kept,
    options,
    status,
    exists: (key: string) => reach(() => Number(kept.has(key))),
    set: (key: string, _value: string, ...how: unknown[]) =>
      reach(
        () => (
          options.set(key, how),
          how.includes('NX') && kept.has(key) ? null : (add(key), 'OK')
        ),
      ),
    ttl: () => reach(() => 60),
    pfcount: (key: string) => reach(() => kept.get(key)?.size ?? 0),
    multi() {
      const steps: (() => unknown)[] = [];
      const write = {
        incr: (key: string) => (
          steps.push(() => counts.set(key, (counts.get(key) ?? 0) + 1).get(key)),
          write
        ),
        pfadd: (key: string, id: string) => (steps.push(() => add(key, id)), write),
        expire: (key: string, seconds: number, mode?: string) => (
          steps.push(
            () => kept.has(key) && !(mode === 'NX' && lasts.has(key)) && lasts.set(key, seconds),
          ),
          write
        ),
        exec: () => reach(() => steps.map((step) => [null, step()])),
      };
      return write;
    },
  };
};

describe('the check for bots', () => {
  let turnstile: FakeTurnstile;
  let valkey: ReturnType<typeof memory>;
  let check: BotCheck;
  let clock: TestClock;

  const checkWith = (change: Partial<Env> = {}, store = valkey) =>
    new BotCheck({ ...turnstile.env, ...change } as Env, store as unknown as Redis, clock);
  /** 'in', or the code of the refusal. */
  const ask = (buyer: string, token?: string, event = 'event', by = check) =>
    by.requirePassed(event, buyer, token).then(
      () => 'in',
      (error: DomainError) => error.code,
    );

  beforeEach(async () => {
    turnstile = await FakeTurnstile.start();
    valkey = memory();
    clock = new TestClock();
    check = checkWith();
  });
  afterEach(() => turnstile.close());

  it('says where the browser gets one, and lets in whoever comes back with it', async () => {
    const refusal = await check
      .requirePassed('event', 'asha', undefined)
      .catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(DomainError);
    expect(refusal).toMatchObject({
      code: CHECK_REQUIRED,
      details: {
        siteKey: FAKE_TURNSTILE.siteKey,
        script: `${turnstile.url}/api.js?render=explicit`,
      },
    });
    expect(turnstile.asked).toEqual([]);
    expect(await ask('asha', solvedCheck())).toBe('in');
  });

  it('is asked once for each buyer and event', async () => {
    await check.requirePassed('event', 'asha', solvedCheck());
    expect(await ask('asha')).toBe('in');
    expect(await ask('ravi')).toBe(CHECK_REQUIRED);
    expect(await ask('asha', undefined, 'another event')).toBe(CHECK_REQUIRED);
    expect(valkey.options.get('shield:{event}:passed:asha')).toEqual(['EX', 3600]);
  });

  it('serves one account, however many send it at once and as Cloudflare does not notice', async () => {
    const token = solvedCheck();
    const answers = await Promise.all(
      Array.from({ length: 20 }, (_, bot) => ask(`bot-${bot}`, token)),
    );
    expect(answers.toSorted()).toEqual([
      'in',
      ...Array.from({ length: 19 }, () => 'shield.check_failed'),
    ]);
    // As long as Cloudflare would take it
    expect(
      [...valkey.options].filter(([key]) => key.startsWith('shield:token:')).map(([, how]) => how),
    ).toEqual([['PX', 5 * 60_000, 'NX']]);
  });

  it.each([
    ['made up', 'nonsense', null],
    ['too long to be one', `solved-${'x'.repeat(3000)}`, null],
    ['spent', solvedCheck(), { 'error-codes': ['timeout-or-duplicate'] }],
    // The answer depends on what the browser sent, so it must not open the door
    ['refused in a way we do not know', solvedCheck(), { 'error-codes': ['bad-request'] }],
    ['refused without a word', solvedCheck(), { 'error-codes': [] }],
    ['stopped on its way, for what is in it', solvedCheck(), 'blocked'],
  ] as const)('refuses one that is %s', async (_what, token, trouble) => {
    turnstile.trouble = trouble;
    expect(await ask('bot', token)).toBe('shield.check_failed');
    expect(await check.loadFigures('event')).toMatchObject({ asked: 1, through: 0 });
  });

  it.each([
    ['is broken', 'broken'],
    ['answers with something else', 'not json'],
    ['has trouble of its own', { 'error-codes': ['internal-error'] }],
    ['takes no more questions from us', 'limited'],
    ['does not know our key', { 'error-codes': ['invalid-input-secret'] }],
  ] as const)('lets buyers in and counts them when Cloudflare %s', async (_what, trouble) => {
    turnstile.trouble = trouble;
    expect(await ask('asha', solvedCheck())).toBe('shield.check_busy');
    clock.advance(11);
    expect(await ask('asha', solvedCheck())).toBe('in');
    expect(await check.loadFigures('event')).toEqual({ asked: 1, through: 1, unchecked: 1 });
    // It counts for this once
    expect(await ask('asha')).toBe(CHECK_REQUIRED);
  });

  it('asks Cloudflare about ten in a minute for one account, or a script could use up what it answers us', async () => {
    const answers = await Promise.all(
      Array.from({ length: 30 }, () => ask('bot', `made up ${Math.random()}`)),
    );
    expect(new Set(answers)).toEqual(new Set(['shield.check_failed']));
    expect(turnstile.asked).toHaveLength(10);
    expect(await ask('asha', solvedCheck())).toBe('in');
  });

  it('opens to nobody because of one question that went wrong, but does once Cloudflare has been silent for ten seconds', async () => {
    const strange = solvedCheck();
    turnstile.trouble = 'broken';
    turnstile.troubleFor = [strange];
    expect(await ask('asha', solvedCheck())).toBe('in');
    await expect(check.requirePassed('event', 'bot', strange)).rejects.toBeInstanceOf(
      UnavailableError,
    );
    expect(await check.loadFigures('event')).toEqual({ asked: 2, through: 1, unchecked: 0 });

    turnstile.troubleFor = null;
    clock.advance(9);
    expect(await ask('ravi', solvedCheck())).toBe('shield.check_busy');
    clock.advance(2);
    expect(await ask('ravi', solvedCheck())).toBe('in');
  });

  it('opens to nobody because of one question that went wrong after a quiet hour', async () => {
    expect(await ask('asha', solvedCheck())).toBe('in');
    clock.advance(3600);
    turnstile.trouble = 'broken';
    expect(await ask('ravi', solvedCheck())).toBe('shield.check_busy');
  });

  it('opens to no bot that knows how to make its own questions go wrong, however long it does', async () => {
    const strange = Array.from({ length: 10 }, solvedCheck);
    turnstile.trouble = 'broken';
    turnstile.troubleFor = strange;
    for (const [i, token] of strange.entries()) {
      expect(await ask(`bot-${i}`, token)).toBe('shield.check_busy');
      clock.advance(11);
    }
    expect(await ask('asha', solvedCheck())).toBe('in');
  });

  it('stays open for as long as Cloudflare is down', async () => {
    turnstile.trouble = 'broken';
    const answers: string[] = [];
    for (let i = 0; i < 13; i++) {
      answers.push(await ask(`buyer-${i}`, solvedCheck()));
      clock.advance(10);
    }
    expect(answers).toEqual(['shield.check_busy', ...Array.from({ length: 12 }, () => 'in')]);
  });

  it.each([
    ['yes', solvedCheck, 'in'],
    ['no', () => 'made up', 'shield.check_failed'],
  ])(
    'starts to count again once Cloudflare has said %s to somebody',
    async (_what, token, said) => {
      turnstile.trouble = 'broken';
      expect(await ask('asha', solvedCheck())).toBe('shield.check_busy');
      clock.advance(8);
      turnstile.trouble = null;
      expect(await ask('ravi', token())).toBe(said);
      clock.advance(8);
      turnstile.trouble = 'broken';
      expect(await ask('asha', solvedCheck())).toBe('shield.check_busy');
    },
  );

  it('asks Cloudflare about 100 at once, and whoever is too many keeps their solved check', async () => {
    turnstile.trouble = 'silent';
    const waiting = Array.from({ length: 100 }, (_, i) => ask(`buyer-${i}`, solvedCheck()));
    await vi.waitFor(() => expect(turnstile.asked).toHaveLength(100));
    const token = solvedCheck();
    expect(await ask('asha', token)).toBe('shield.check_busy');
    turnstile.trouble = null;
    await Promise.all(waiting);
    expect(await ask('asha', token)).toBe('in');
  });

  it('says in the log when something in between stops our questions, and never the token', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    onTestFinished(() => void warn.mockRestore());
    turnstile.trouble = 'blocked';
    const token = solvedCheck();
    expect(await ask('asha', token)).toBe('shield.check_failed');
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('403'));
    expect(String(warn.mock.calls)).not.toContain(token);
  });

  it('waits two seconds for Cloudflare and no longer', async () => {
    turnstile.trouble = 'silent';
    const since = performance.now();
    expect(await ask('asha', solvedCheck())).toBe('shield.check_busy');
    expect(performance.now() - since).toBeGreaterThan(1_500);
    expect(performance.now() - since).toBeLessThan(4_000);
  });

  it('still asks for one while Valkey is away, and does not wait for it', async () => {
    const alone = checkWith({}, memory('reconnecting'));
    expect(await ask('asha', undefined, 'event', alone)).toBe(CHECK_REQUIRED);
    expect(await ask('asha', solvedCheck(), 'event', alone)).toBe('in');
  });

  it('is off without keys, and says so in production', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    onTestFinished(() => void warn.mockRestore());
    const off = checkWith({
      TURNSTILE_SITE_KEY: undefined,
      TURNSTILE_SECRET_KEY: undefined,
      NODE_ENV: 'production',
    });
    off.onModuleInit();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('TURNSTILE_SITE_KEY'));
    expect(await ask('asha', undefined, 'event', off)).toBe('in');
    expect(await off.loadFigures('event')).toBeNull();
  });

  it('soon forgets a question about an event nobody has solved it for, since it may be made up', async () => {
    await ask('bot');
    expect(Object.fromEntries(valkey.lasts)).toEqual({ 'shield:{event}:asked': 3600 });
    await ask('asha', solvedCheck());
    await ask('ravi');
    expect(Object.fromEntries(valkey.lasts)).toEqual({
      'shield:{event}:asked': 90 * 24 * 3600,
      'shield:{event}:through': 90 * 24 * 3600,
    });
  });

  it('counts one account for ten events in a minute, or it could fill our memory with made-up ones', async () => {
    for (let i = 0; i < 30; i++) {
      expect(await ask('bot', undefined, `made-up-${i}`)).toBe(CHECK_REQUIRED);
    }
    expect([...valkey.kept.keys()].filter((key) => key.endsWith(':asked'))).toHaveLength(10);
  });

  it('counts people, not questions', async () => {
    await ask('asha');
    await ask('asha', solvedCheck());
    await ask('ravi');
    expect(await check.loadFigures('event')).toEqual({ asked: 2, through: 1, unchecked: 0 });
    expect(await check.loadFigures('another event')).toBeNull();
  });
});
