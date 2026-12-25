import { describe, expect, it } from 'vitest';
import {
  between,
  fit,
  keepInside,
  MAX_SCALE,
  toMap,
  toScreen,
  zoomAt,
} from '@/common/helpers/camera';

const view = { width: 400, height: 300 };
const box = { left: -100, top: -50, right: 100, bottom: 50 };
const whole = fit(box, view, 20);

describe('camera', () => {
  it('fits the whole venue inside the margin', () => {
    expect(whole).toEqual({ x: 0, y: 0, scale: 1.8 });
    expect(toScreen(whole, view, { x: -100, y: 0 })).toEqual({ x: 20, y: 150 });
    expect(fit({ left: 0, top: 0, right: 2, bottom: 2 }, view, 20).scale).toBe(MAX_SCALE);
  });

  it('zooms around the finger', () => {
    const at = { x: 310, y: 40 };
    const under = toMap(whole, view, at);
    const closer = zoomAt(whole, view, at, 9);
    expect(closer.scale).toBe(9);
    expect(toMap(closer, view, at).x).toBeCloseTo(under.x);
    expect(toMap(closer, view, at).y).toBeCloseTo(under.y);
  });

  it('cannot be lost: no further out than the venue, no closer than a seat, not past the edge', () => {
    expect(keepInside({ x: 90, y: 40, scale: 0.1 }, whole, box)).toEqual({
      x: 0,
      y: 0,
      scale: whole.scale,
    });
    expect(keepInside({ x: 0, y: 0, scale: 999 }, whole, box).scale).toBe(MAX_SCALE);
    const far = keepInside({ x: 5_000, y: -5_000, scale: 20 }, whole, box);
    expect(far.x).toBeGreaterThan(80);
    expect(far.x).toBeLessThanOrEqual(100);
    expect(far.y).toBeGreaterThanOrEqual(-50);
  });

  it('moves from one view to another, ending exactly there', () => {
    const target = { x: 60, y: 20, scale: 30 };
    expect(between(whole, target, 0)).toEqual(whole);
    const end = between(whole, target, 1);
    expect([end.x, end.y, end.scale].map((n) => Math.round(n * 1e6) / 1e6)).toEqual([60, 20, 30]);
    expect(between(whole, { ...whole, x: 10 }, 0.5).x).toBeCloseTo(5);
  });
});
