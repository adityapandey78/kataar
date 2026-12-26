import { STAGE_SHAPE } from '@kataar/shared';
import { CURRENCY } from '@/common/constants/currency';
import type { SeatMap } from '@/common/types/event';

/** Real sales give minutes; nobody waits minutes on a landing page. */
export const HOLD_SECONDS = 20;
export const MAX_SEATS = 4;

export const SECTIONS = [
  { id: 'stalls', name: 'Stalls', priceMinor: 250_000, currency: CURRENCY },
  { id: 'circle', name: 'Circle', priceMinor: 120_000, currency: CURRENCY },
];

const row = (label: string, seats: number, firstIndex: number) => ({ label, seats, firstIndex });
export const HOUSE: SeatMap = {
  seatCount: 98,
  stage: { label: 'Stage', shape: STAGE_SHAPE.RECTANGLE, x: 0, y: -3, width: 9, depth: 2 },
  sections: [
    {
      id: 'stalls',
      placement: { x: 0, y: 0, rotation: 0, curveRadius: 15 },
      rows: [row('A', 9, 0), row('B', 10, 9), row('C', 11, 19), row('D', 12, 30)],
    },
    {
      id: 'circle',
      placement: { x: 0, y: 5.9, rotation: 0, curveRadius: 20.9 },
      rows: [row('E', 13, 42), row('F', 14, 55), row('G', 14, 69), row('H', 15, 83)],
    },
  ],
};
