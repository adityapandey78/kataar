import type { NoteKey } from './signed-note.ts';

/** `size` is how many had joined when sales opened: the numbers 1 to `size` are drawn, later ones queue behind them. */
export interface Draw {
  seed: string;
  size: number;
}

const ROUNDS = 6;
const encoder = new TextEncoder();

/**
 * Where a number stands in the queue. The draw is a shuffle that can be worked out for one number at a time (a Feistel
 * network), so nobody has to sort or store the order of millions, and anyone with the seed can repeat it.
 */
export const positionOf = async (number: number, { seed, size }: Draw): Promise<number> => {
  if (number > size) {
    return number;
  }
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(seed),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  // Shuffles the smallest square of a power of two that holds everyone, and goes on until it lands on one of them
  const half = 2 ** Math.max(1, Math.ceil(Math.log2(size) / 2));
  let index = number - 1;
  do {
    index = await shuffled(key, index, half);
  } while (index >= size);
  return index + 1;
};

/** Published before the draw: whoever has the seed afterwards can see that it was this one. */
export const commitmentTo = async (seed: string): Promise<string> => {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(seed))),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
};

const shuffled = async (key: NoteKey, index: number, half: number): Promise<number> => {
  let [left, right] = [Math.floor(index / half), index % half];
  for (let round = 0; round < ROUNDS; round++) {
    const mixed = new DataView(
      await crypto.subtle.sign('HMAC', key, encoder.encode(`${round}:${right}`)),
    ).getUint32(0);
    [left, right] = [right, (left + mixed) % half];
  }
  return left * half + right;
};
