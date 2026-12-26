import { describe, expect, it } from 'vitest';
import { placeUnder } from '@/common/helpers/drop-place';

const control = (top: number) => ({ top, bottom: top + 48 });

describe('where a list opens', () => {
  it('opens under its control when there is room', () => {
    expect(
      placeUnder(control(100), { neededHeight: 300, windowHeight: 800, scrollableHeight: 1_000 }),
    ).toEqual({
      scrollBy: 0,
      isAbove: false,
      room: 640,
    });
  });

  it('has the page scroll by what is missing', () => {
    // 800 - 648 - the gap of 12 leaves 140 of the 300 it needs
    expect(
      placeUnder(control(600), { neededHeight: 300, windowHeight: 800, scrollableHeight: 1_000 }),
    ).toEqual({
      scrollBy: 160,
      isAbove: false,
      room: 300,
    });
  });

  it('never scrolls the name of the control away', () => {
    expect(
      placeUnder(control(200), { neededHeight: 700, windowHeight: 400, scrollableHeight: 1_000 }),
    ).toEqual({
      scrollBy: 152,
      isAbove: false,
      room: 292,
    });
  });

  it('is shorter, and still under it, when the page cannot scroll that far', () => {
    expect(
      placeUnder(control(500), { neededHeight: 352, windowHeight: 800, scrollableHeight: 20 }),
    ).toEqual({
      scrollBy: 20,
      isAbove: false,
      room: 260,
    });
  });

  it('opens above only where the page ends and not even four rows fit', () => {
    expect(
      placeUnder(control(700), { neededHeight: 352, windowHeight: 800, scrollableHeight: 0 }),
    ).toEqual({
      scrollBy: 0,
      isAbove: true,
      room: 652,
    });
  });

  it('counts a short list by its own height, not by four rows', () => {
    expect(
      placeUnder(control(640), { neededHeight: 96, windowHeight: 800, scrollableHeight: 0 }),
    ).toEqual({
      scrollBy: 0,
      isAbove: false,
      room: 100,
    });
  });
});
