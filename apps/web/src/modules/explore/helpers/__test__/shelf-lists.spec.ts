import { describe, expect, it } from 'vitest';
import { AFFORDABLE_MINOR } from '@kataar/shared';
import { SHELF_FILTERS } from '@/modules/explore/constants/shelves';
import { PRICE } from '@/modules/explore/constants/filters';
import { exploreHref } from '@/modules/explore/helpers/address';
import { NO_FILTERS, toMaxPriceMinor } from '@/modules/explore/helpers/filters';

describe('the list behind a shelf', () => {
  it.each([
    ['weekend', '/explore/pune/this-weekend'],
    ['picked', '/explore/pune?picked=yes'],
    ['affordable', '/explore/pune?price=500'],
    ['for_children', '/explore/pune?children=yes'],
    ['next_weekend', '/explore/pune/next-weekend'],
    ['fresh', '/explore/pune?sort=new'],
    ['festivals', '/explore/pune/festivals'],
    ['outdoors', '/explore/pune?setting=outdoors'],
  ] as const)('of "%s" is %s', (shelf, address) => {
    expect(exploreHref({ ...NO_FILTERS, city: 'Pune', ...SHELF_FILTERS[shelf] })).toBe(address);
  });

  it('has the same limit as "Under ₹500"', () => {
    expect(toMaxPriceMinor(PRICE.UP_TO_500)).toBe(AFFORDABLE_MINOR);
  });
});
