import { expect, it } from 'vitest';
import { Icons, MEANINGS } from '@/stories/icon-names';

it('gives every drawing one meaning', () => {
  expect(Object.values(MEANINGS).flatMap(Object.keys).toSorted()).toEqual(
    Object.keys(Icons).toSorted(),
  );
});
