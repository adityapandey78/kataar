import { describe, expect, it } from 'vitest';
import { sectionCentre, placeSections } from '@/common/helpers/seat-geometry';
import { stadiumBlocks } from '@/common/helpers/stadium';
import {
  addStage,
  arrangeSections,
  createStartingMap,
} from '@/modules/shows/helpers/map-arrangement';
import { findOverlaps } from '@/modules/shows/helpers/map-overlaps';
import {
  bendSection,
  changeStage,
  drawRowsPath,
  getAngleToward,
  getBend,
  getMaxBend,
  movePart,
  resizeSection,
  toDrawnSections,
  toMapBody,
  turnSection,
} from '@/modules/shows/helpers/venue-map';
import type { DrawnSection, MapDrawing } from '@/modules/shows/types/helpers';

const rowsOf = (...seats: number[]) =>
  seats.map((count, i) => ({ label: String(i + 1), seats: count }));
const [stalls, floor, box] = toDrawnSections([
  {
    id: 'stalls',
    name: 'Stalls',
    kind: 'reserved',
    capacity: 33,
    placement: null,
    rows: rowsOf(10, 11, 12),
  },
  {
    id: 'floor',
    name: 'Floor',
    kind: 'general_admission',
    capacity: 300,
    placement: null,
    rows: [],
  },
  { id: 'box', name: 'Box', kind: 'reserved', capacity: 4, placement: null, rows: rowsOf(2, 2) },
]) as [DrawnSection, DrawnSection, DrawnSection];
const all = [stalls, floor, box];
const at = { x: 0, y: 0, rotation: 0 };

describe('the first drawing of a venue', () => {
  it('places every section and a stage, apart from each other', () => {
    const drawing = arrangeSections(all);
    expect(Object.keys(drawing.placements)).toEqual(['stalls', 'floor', 'box']);
    expect(drawing.stage).toMatchObject({ label: 'Stage', shape: 'rectangle', x: 0 });
    expect(findOverlaps(all, drawing)).toEqual([]);
    expect(drawing.placements.floor).toMatchObject({
      rotation: 0,
      width: expect.any(Number),
      depth: expect.any(Number),
    });
    expect(drawing.placements.stalls).not.toHaveProperty('width');
  });

  it('keeps many large sections apart and on the map', () => {
    const many = Array.from({ length: 100 }, (_, i): DrawnSection => ({
      ...stalls,
      id: String(i),
      rows: rowsOf(...Array.from({ length: 10 }, () => 200)).map((row, r) => ({
        ...row,
        firstIndex: r * 200,
      })),
    }));
    const drawing = arrangeSections(many);
    expect(findOverlaps(many, drawing)).toEqual([]);
    for (const { x, y } of Object.values(drawing.placements)) {
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(5_000);
    }
  });

  it('is the map the venue already has, when it has one', () => {
    const placed = { ...at, y: 4 };
    expect(
      createStartingMap({ stage: null, sections: [{ id: 'box', placement: placed }] }, [box]),
    ).toEqual({ stage: null, placements: { box: placed } });
    expect(
      createStartingMap({ stage: null, sections: [{ id: 'box', placement: null }] }, [box]),
    ).toEqual(arrangeSections([box]));
  });
});

describe('changing the drawing', () => {
  const drawing: MapDrawing = {
    stage: { label: 'Stage', shape: 'ellipse', x: 0, y: -10, width: 10, depth: 4 },
    placements: { stalls: { ...at, curveRadius: 20 }, floor: { ...at, width: 10, depth: 6 } },
  };

  it('moves a section or the stage in half seats, and never off the map', () => {
    expect(movePart(drawing, 'stalls', { x: 3.3, y: -1.1 }).placements.stalls).toEqual({
      x: 3.5,
      y: -1,
      rotation: 0,
      curveRadius: 20,
    });
    expect(movePart(drawing, 'stage', { x: 1, y: 9_000 }).stage).toMatchObject({
      x: 1,
      y: 5_000,
      width: 10,
    });
    const uneven = { ...drawing, placements: { stalls: { ...at, x: 3.25, y: 0.6 } } };
    expect(movePart(uneven, 'stalls', { x: 10 }).placements.stalls).toMatchObject({
      x: 10,
      y: 0.6,
    });
    expect(movePart(drawing, 'gone', { x: 1, y: 1 })).toEqual(drawing);
  });

  it('turns a section around its own middle', () => {
    const before = sectionCentre(stalls.rows, drawing.placements.stalls!);
    const { stalls: after } = turnSection(drawing, stalls, 90).placements;
    expect(after!.rotation).toBe(90);
    expect(sectionCentre(stalls.rows, after!).x).toBeCloseTo(before.x, 1);
    expect(sectionCentre(stalls.rows, after!).y).toBeCloseTo(before.y, 1);
    expect(
      [turnSection(drawing, stalls, 270), turnSection(drawing, stalls, -180)].map(
        ({ placements }) => placements.stalls!.rotation,
      ),
    ).toEqual([-90, 180]);
  });

  it('turns toward the pointer in steps of five degrees', () => {
    expect(
      [
        { x: 0, y: -9 },
        { x: 9, y: 0 },
        { x: 0, y: 9 },
        { x: -9, y: -8.6 },
      ].map((point) => getAngleToward({ x: 0, y: 0 }, point)),
    ).toEqual([0, 90, 180, -45]);
  });

  it('bends by how much of a circle the longest row covers', () => {
    const bow = bendSection(drawing, stalls, 90).placements.stalls!;
    expect(bow.curveRadius).toBeCloseTo(12 / (Math.PI / 2), 1);
    expect(getBend(stalls, bow)).toBe(90);
    expect(bendSection(drawing, stalls, 0).placements.stalls).toEqual(at);
    expect(getBend(stalls, at)).toBe(0);
  });

  it('never bends tighter than the API takes', () => {
    for (const section of [
      stalls,
      box,
      { ...box, rows: [{ label: 'A', seats: 1, firstIndex: 0 }] },
    ]) {
      const longest = Math.max(...section.rows.map(({ seats }) => seats));
      const { curveRadius } = bendSection(
        { stage: null, placements: { [section.id]: at } },
        section,
        getMaxBend(section, at),
      ).placements[section.id]!;
      expect(curveRadius).toBeGreaterThanOrEqual(1);
      expect(longest).toBeLessThanOrEqual(2 * Math.PI * curveRadius!);
    }
  });

  it('keeps the bend of a standing section when its width changes', () => {
    const curved = bendSection(drawing, floor, 60);
    const wider = resizeSection(
      resizeSection(curved, floor, { width: 1 }, 60),
      floor,
      { width: 40 },
      60,
    );
    expect(getBend(floor, wider.placements.floor!)).toBe(60);
    expect(wider.placements.floor).toMatchObject({ width: 40, depth: 6 });
  });

  it('puts a new stage in front of everything', () => {
    const { stage } = addStage(
      {
        stage: null,
        placements: { stalls: { ...at, x: 10, y: 20 }, box: { ...at, x: 10, y: 40 } },
      },
      [stalls, box],
    );
    expect(stage).toMatchObject({ x: 10, y: 13.4, depth: 6 });
  });

  it('changes the stage, and sends what the API takes', () => {
    const bigger = changeStage(drawing, { width: 30, label: 'Ring' });
    expect(bigger.stage).toMatchObject({ width: 30, label: 'Ring', depth: 4 });
    expect(toMapBody(bigger)).toEqual({
      stage: bigger.stage,
      sections: [
        { id: 'stalls', placement: drawing.placements.stalls },
        { id: 'floor', placement: drawing.placements.floor },
      ],
    });
    expect(toMapBody({ ...bigger, stage: null })).not.toHaveProperty('stage');
    expect(toMapBody(changeStage(drawing, { label: '  ' })).stage?.label).toBe('Stage');
  });
});

const placed = (
  stallsAt: object,
  boxAt: object,
  stage: MapDrawing['stage'] = null,
): MapDrawing => ({
  stage,
  placements: { stalls: { ...at, ...stallsAt }, box: { ...at, ...boxAt } },
});

describe('overlapping sections', () => {
  it.each([
    ['side by side', {}, { x: 7.7 }, []],
    ['exactly touching', {}, { y: 3.6 }, []],
    ['one into the other', {}, { x: 6 }, [['Stalls', 'Box']]],
    ['one inside the other', {}, { y: 0.6 }, [['Stalls', 'Box']]],
    ['in the hollow of a curve', { curveRadius: 4 }, { y: -5 }, []],
  ])('are found when %s', (_case, stallsAt, boxAt, names) => {
    expect(findOverlaps([stalls, box], placed(stallsAt, boxAt))).toEqual(names);
  });

  it('counts the stage', () => {
    expect(
      findOverlaps(
        [stalls, box],
        placed({}, { x: 40 }, { label: ' ', shape: 'ellipse', x: 40, y: 0, width: 30, depth: 30 }),
      ),
    ).toEqual([['Stage', 'Box']]);
  });

  it('finds none in a stadium of 72 blocks', () => {
    const blocks = toDrawnSections(
      stadiumBlocks().map(({ tier, block, placement, rows }) => ({
        id: `${tier}${block}`,
        name: `${tier} ${block}`,
        kind: 'reserved',
        capacity: 1,
        placement,
        rows,
      })),
    );
    const placements = Object.fromEntries(
      stadiumBlocks().map(({ tier, block, placement }) => [`${tier}${block}`, placement]),
    );
    expect(findOverlaps(blocks, { stage: null, placements })).toEqual([]);
  });
});

describe('the seats of a section', () => {
  it('are one line per row, as long as the row has seats', () => {
    expect(drawRowsPath(box.rows, undefined)).toBe('M-1 0L1 0M-1 1.2L1 1.2');
  });

  it('lie on circles when the section is curved, where the buyer sees them', () => {
    const path = drawRowsPath(stalls.rows, 20);
    const [section] = placeSections({
      seatCount: 0,
      stage: null,
      sections: [{ id: 'stalls', rows: stalls.rows, placement: { ...at, curveRadius: 20 } }],
    })!;
    expect(path.match(/A/g)).toHaveLength(6);
    expect(path).toMatch(/^M-4\.95 -0\.62A20 20 0 0 0 0 0A20 20 0 0 0 4\.95 -0\.62M/);
    expect(section!.outline.some(({ x }) => Math.abs(x + 4.95) < 0.5)).toBe(true);
  });
});
