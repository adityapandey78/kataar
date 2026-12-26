import { expect, it } from 'vitest';
import { placeStadium } from '@/modules/landing/helpers/stadium';

it('has the number of seats the page says it has', () => {
  expect(placeStadium().seatCount).toBe(50_544);
});
