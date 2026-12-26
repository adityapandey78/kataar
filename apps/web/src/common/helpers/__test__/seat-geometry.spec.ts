import { describe, expect, it } from 'vitest';
import {
  findAtPoint,
  nearestSeats,
  pointInSection,
  placeSections,
  seatPosition,
} from '@/common/helpers/seat-geometry';
import type { Placement, SeatMap } from '@/common/types/event';

const rows = [
  { label: 'A', firstIndex: 0, seats: 11 },
  { label: 'B', firstIndex: 11, seats: 14 },
  { label: 'C', firstIndex: 25, seats: 7 },
];
const mapWith = (placement: Placement | null): SeatMap => ({
  seatCount: 32,
  stage: null,
  sections: [{ id: 'stalls', rows, placement }],
});

describe('seat geometry', () => {
  it('centres the front row on the section, facing up, with rows going down', () => {
    expect(seatPosition({ x: 10, y: 20, rotation: 0 }, rows, 0, 5)).toMatchObject({ x: 10, y: 20 });
    const seatBehind = pointInSection({ x: 10, y: 20, rotation: 0 }, 0, 3);
    expect(seatBehind.y).toBeCloseTo(23);
  });

  it('turns clockwise', () => {
    const behind = pointInSection({ x: 0, y: 0, rotation: 90 }, 0, 5);
    expect(behind.x).toBeCloseTo(-5);
    expect(behind.y).toBeCloseTo(0);
  });

  it('keeps every seat of a curved row the same distance from the middle of the curve, turned toward it', () => {
    const placement = { x: 0, y: 0, rotation: 0, curveRadius: 30 };
    for (let seat = 0; seat < 11; seat++) {
      const { x, y, rotation } = seatPosition(placement, rows, 0, seat);
      expect(Math.hypot(x, y + 30)).toBeCloseTo(30);
      expect(Math.tan(-rotation)).toBeCloseTo(x / (y + 30));
    }
  });

  it.each([
    ['straight', { x: 3, y: -4, rotation: 0 }],
    ['turned', { x: 3, y: -4, rotation: 137 }],
    ['curved and turned', { x: 3, y: -4, rotation: -60, curveRadius: 12 }],
  ] as [string, Placement][])(
    'finds every seat from its own position when %s',
    (_case, placement) => {
      const sections = placeSections(mapWith(placement))!;
      rows.forEach((row, r) => {
        for (let seat = 0; seat < row.seats; seat++) {
          const found = findAtPoint(sections, seatPosition(placement, rows, r, seat));
          expect(found?.seat).toEqual({
            index: row.firstIndex + seat,
            row: row.label,
            number: seat + 1,
          });
        }
      });
      expect(findAtPoint(sections, { x: 500, y: 500 })).toBeNull();
    },
  );

  it('finds a standing section', () => {
    const sections = placeSections({
      seatCount: 0,
      stage: null,
      sections: [
        { id: 'floor', rows: [], placement: { x: 0, y: 0, rotation: 0, width: 10, depth: 6 } },
      ],
    })!;
    expect(findAtPoint(sections, { x: 4, y: 5 })).toMatchObject({
      section: { id: 'floor' },
      seat: null,
    });
    expect(findAtPoint(sections, { x: 4, y: 7 })).toBeNull();
    expect(sections[0]?.box).toEqual({ left: -5, top: 0, right: 5, bottom: 6 });
  });

  it('leads from a point where nobody sits to the nearest seats, and leaves a point among them alone', () => {
    // Two stands around a pitch, each with its front row 20 from the middle
    const sections = placeSections({
      seatCount: 64,
      stage: null,
      sections: [
        { id: 'south', rows, placement: { x: 0, y: 20, rotation: 0, curveRadius: 20 } },
        { id: 'west', rows, placement: { x: -20, y: 0, rotation: 90, curveRadius: 20 } },
      ],
    })!;
    for (const [point, id] of [
      [{ x: 1, y: 9 }, 'south'],
      [{ x: -12, y: 1 }, 'west'],
      [{ x: 3, y: 90 }, 'south'],
      [{ x: 0, y: 0 }, 'south'],
    ] as const) {
      expect(findAtPoint(sections, nearestSeats(sections, point))).toMatchObject({
        section: { id },
        seat: {},
      });
    }
    const among = { x: 1.2, y: 21 };
    expect(nearestSeats(sections, among).x).toBeCloseTo(among.x);
    expect(nearestSeats(sections, among).y).toBeCloseTo(among.y);
  });

  it('has no map for a venue without placed sections', () => {
    expect(placeSections(mapWith(null))).toBeNull();
  });
});
