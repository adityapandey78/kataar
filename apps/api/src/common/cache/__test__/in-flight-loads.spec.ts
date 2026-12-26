import { describe, expect, it } from 'vitest';
import { InFlightLoads } from '@/common/cache/in-flight-loads.js';

describe('an answer that many ask for at once', () => {
  it('is worked out once, and only for the ids that nobody is asking for already', async () => {
    const shared = new InFlightLoads<string>();
    const asked: string[][] = [];
    const { promise: ready, resolve } = Promise.withResolvers<void>();
    const ask = async (ids: string[]) => {
      asked.push(ids);
      await ready;
      return new Map(ids.map((id) => [id, `about ${id}`]));
    };
    const answers = [shared.of(['a'], ask), shared.of(['a', 'b'], ask), shared.of(['b'], ask)];
    resolve();
    expect(
      (await Promise.all(answers)).map((answer) => [answer.get('a'), answer.get('b')]),
    ).toEqual([
      ['about a', undefined],
      ['about a', 'about b'],
      [undefined, 'about b'],
    ]);
    expect(asked).toEqual([['a'], ['b']]);
    // It is not kept: whoever comes later asks anew
    await shared.of(['a'], ask);
    expect(asked).toHaveLength(3);
  });

  it('that fails, fails for all of them, and the next one tries again', async () => {
    const shared = new InFlightLoads<number>();
    const fails = () => Promise.reject(new Error('no'));
    const both = await Promise.allSettled([shared.of(['a'], fails), shared.of(['a'], fails)]);
    expect(both.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
    expect(await shared.of(['a'], () => Promise.resolve(new Map([['a', 1]])))).toEqual(
      new Map([['a', 1]]),
    );
  });
});
