import { expect, it } from 'vitest';
import { opensElsewhere } from '@/common/helpers/opens-elsewhere';

const plainPress = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

it('follows a plain press here', () => {
  expect(opensElsewhere(plainPress)).toBe(false);
});

it.each(['metaKey', 'ctrlKey', 'shiftKey', 'altKey'])(
  'leaves a press with %s to the browser',
  (key) => {
    expect(opensElsewhere({ ...plainPress, [key]: true })).toBe(true);
  },
);
