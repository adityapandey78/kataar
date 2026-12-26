import { expect, it } from 'vitest';
import { keyRevoked, passkeyRemoved } from '@/modules/settings/helpers/settings-messages';

it('names what is gone, and leaves no colon behind when it had no name', () => {
  expect(keyRevoked('Box office till')).toMatchObject({
    success: { text: 'Key revoked: Box office till' },
    failure: { text: 'This key still works: Box office till' },
  });
  expect(keyRevoked('')).toMatchObject({
    success: {
      text: 'Key revoked',
      screenReaderText: 'The key is revoked. It stops working within a few seconds.',
    },
    failure: { text: 'This key still works' },
  });
  expect(passkeyRemoved('Chrome on a Mac').failure).toBe('Passkey not removed: Chrome on a Mac');
  expect(passkeyRemoved('').failure).toBe('Passkey not removed');
});
