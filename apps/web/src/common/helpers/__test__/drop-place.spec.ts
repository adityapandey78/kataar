import { describe, expect, it } from 'vitest';
import { placeUnder } from '@/common/helpers/drop-place';

const control = (top: number) => ({ top, bottom: top + 48 });

describe('where a list opens', () => {
  it('opens under its control when there is room', () => {
    expect(placeUnder(control(100), { need: 300, window: 800, canScroll: 1_000 })).toEqual({
      scroll: 0,
      above: false,
      room: 640,
    });
  });

  it('has the page scroll by what is missing', () => {
    // 800 - 648 - the gap of 12 leaves 140 of the 300 it needs
    expect(placeUnder(control(600), { need: 300, window: 800, canScroll: 1_000 })).toEqual({
      scroll: 160,
      above: false,
      room: 300,
    });
  });

  it('never scrolls the name of the control away', () => {
    expect(placeUnder(control(200), { need: 700, window: 400, canScroll: 1_000 })).toEqual({
      scroll: 152,
      above: false,
      room: 292,
    });
  });

  it('is shorter, and still under it, when the page cannot scroll that far', () => {
    expect(placeUnder(control(500), { need: 352, window: 800, canScroll: 20 })).toEqual({
      scroll: 20,
      above: false,
      room: 260,
    });
  });

  it('opens above only where the page ends and not even four rows fit', () => {
    expect(placeUnder(control(700), { need: 352, window: 800, canScroll: 0 })).toEqual({
      scroll: 0,
      above: true,
      room: 652,
    });
  });

  it('counts a short list by its own height, not by four rows', () => {
    expect(placeUnder(control(640), { need: 96, window: 800, canScroll: 0 })).toEqual({
      scroll: 0,
      above: false,
      room: 100,
    });
  });
});
