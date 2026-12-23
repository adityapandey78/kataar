import { describe, expect, it } from 'vitest';
import { UuidPipe } from '@/common/http/uuid.pipe.js';

const id = '0198f0a0-abcd-7000-8000-00000000000f';
const read = (value: string) => new UuidPipe().transform(value, { type: 'param' });

describe('an id in an address', () => {
  it('has one spelling, whatever was typed', async () => {
    expect(await read(id.toUpperCase())).toBe(id);
    expect(await read(id)).toBe(id);
  });

  it('is refused when it is none', async () => {
    await expect(read('not-an-id')).rejects.toThrow('uuid');
  });
});
