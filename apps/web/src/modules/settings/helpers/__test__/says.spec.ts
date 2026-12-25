import { expect, it } from 'vitest';
import { keyRevoked, passkeyRemoved } from '@/modules/settings/helpers/says';

it('names what is gone, and leaves no colon behind when it had no name', () => {
  expect(keyRevoked('Box office till')).toMatchObject({
    done: { words: 'Key revoked: Box office till' },
    failed: { words: 'This key still works: Box office till' },
  });
  expect(keyRevoked('')).toMatchObject({
    done: {
      words: 'Key revoked',
      spoken: 'The key is revoked. It stops working within a few seconds.',
    },
    failed: { words: 'This key still works' },
  });
  expect(passkeyRemoved('Chrome on a Mac').failed).toBe('Passkey not removed: Chrome on a Mac');
  expect(passkeyRemoved('').failed).toBe('Passkey not removed');
});
