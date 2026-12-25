import type { EventSection } from '@/common/types/event';

/** From the dearest price down. All are light enough to stand out on the dark map, and none is close to the pink of "yours". */
const COLOURS = ['#ffcf4a', '#7fc7ff', '#8fe3a6', '#c7a8ff', '#f8f3ea'];

/** One colour per price, by section id. Prices past the fifth share the last colour; the price itself is always written too. */
export const priceColours = (
  sections: Pick<EventSection, 'id' | 'priceMinor'>[],
): Record<string, string> => {
  const prices = [...new Set(sections.map((section) => section.priceMinor))].toSorted(
    (a, b) => b - a,
  );
  return Object.fromEntries(
    sections.map(({ id, priceMinor }) => [
      id,
      COLOURS[Math.min(prices.indexOf(priceMinor), COLOURS.length - 1)]!,
    ]),
  );
};
