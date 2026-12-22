import { expect, it } from 'vitest';
import { stadium } from '@/modules/landing/helpers/stadium';

it('has the number of seats the page says it has', () => {
  expect(stadium().seatCount).toBe(50_544);
});
