import type { SectionSales } from '@/common/types/services';
import type { PriceGroup } from '@/modules/shows/types/helpers';

const sum = (group: SectionSales[], key: 'capacity' | 'sold' | 'held' | 'available') =>
  group.reduce((total, section) => total + section[key], 0);

/** Sections that sell the same ticket stand together, the dearest first. */
export const byPrice = (sections: SectionSales[]): PriceGroup[] => {
  const groups = Map.groupBy(
    sections,
    ({ ticketType, priceMinor }) => `${priceMinor}:${ticketType}`,
  ).values();
  return [...groups]
    .map((group) => {
      const { ticketType, priceMinor, currency } = group[0]!;
      return {
        ticketType,
        priceMinor,
        currency,
        capacity: sum(group, 'capacity'),
        sold: sum(group, 'sold'),
        held: sum(group, 'held'),
        available: sum(group, 'available'),
        sections: group,
      };
    })
    .toSorted((a, b) => b.priceMinor - a.priceMinor);
};
