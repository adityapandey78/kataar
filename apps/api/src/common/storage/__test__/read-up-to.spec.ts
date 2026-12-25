import { describe, expect, it } from 'vitest';
import { readUpTo } from '@/common/storage/read-up-to.js';

/** Sends a hundred bytes at a time for as long as somebody listens, and never says how much is to come. */
const endless = () => {
  const sent = { parts: 0, ended: false };
  const body = new ReadableStream<Uint8Array>({
    pull: (to) => {
      sent.parts++;
      to.enqueue(new Uint8Array(100));
    },
    cancel: () => {
      sent.ended = true;
    },
  });
  return { sent, response: new Response(body) };
};

describe('reading a file that somebody else sent', () => {
  it('reads all of one that is as long as it may be', async () => {
    expect(await readUpTo(new Response(new Uint8Array([1, 2, 3])), 3)).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(await readUpTo(new Response(null), 3)).toHaveLength(0);
  });

  it('stops at one that is longer, and hangs up', async () => {
    const { sent, response } = endless();
    expect(await readUpTo(response, 1_000)).toBeNull();
    expect(sent.ended).toBe(true);
    expect(sent.parts).toBeLessThan(20);
  });
});
