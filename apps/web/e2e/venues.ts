import { FIELD_RADIUS, stadiumBlocks } from '../src/common/helpers/stadium.ts';

export interface Venue {
  stage?: object;
  /** Sections with the same price share a ticket type. */
  sections: { name: string; kind: string; priceMinor: number; [detail: string]: unknown }[];
}

/** 20 reserved seats (Stalls, ₹2,500) and a standing Floor (₹999), without a venue map. */
export const theatre: Venue = {
  sections: [
    {
      name: 'Stalls',
      kind: 'reserved',
      priceMinor: 250_000,
      rows: [
        { label: 'A', seats: 10 },
        { label: 'B', seats: 10 },
      ],
    },
    { name: 'Floor', kind: 'general_admission', priceMinor: 99_900, capacity: 100 },
  ],
};

/** Its Floor alone. */
export const floorOnly: Venue = {
  sections: theatre.sections.filter(({ kind }) => kind === 'general_admission'),
};

/** The same theatre with a map. */
export const theatreWithMap: Venue = {
  stage: { label: 'Stage', shape: 'rectangle', x: 0, y: -9, width: 12, depth: 3 },
  sections: theatre.sections.map((section) => ({
    ...section,
    placement:
      section.name === 'Stalls'
        ? { x: 0, y: 2, rotation: 0, curveRadius: 20 }
        : { x: 0, y: -6, rotation: 0, width: 12, depth: 6 },
  })),
};

const TIER_PRICES: Record<string, number> = { Lower: 450_000, Club: 900_000, Upper: 150_000 };

/** The landing page's cricket ground with prices: 50,544 seats. */
export const stadium = (): Venue => {
  return {
    stage: {
      label: 'Pitch',
      shape: 'ellipse',
      x: 0,
      y: 0,
      width: FIELD_RADIUS * 2,
      depth: FIELD_RADIUS * 2,
    },
    sections: stadiumBlocks().map(({ tier, block, placement, rows }) => ({
      name: `${tier} ${Object.keys(TIER_PRICES).indexOf(tier) + 1}${String(block).padStart(2, '0')}`,
      kind: 'reserved',
      priceMinor: TIER_PRICES[tier]!,
      rows,
      placement,
    })),
  };
};
