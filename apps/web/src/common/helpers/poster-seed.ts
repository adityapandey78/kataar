export interface Palette {
  ground: string;
  a: string;
  b: string;
  paper: string;
  dark: string;
}

/** Flat print inks. Every pair used for type (paper on dark, dark on paper) passes AA. */
const PALETTES = [
  { ground: '#e5371f', a: '#ffb321', b: '#3a0d2e', paper: '#fbe6c8', dark: '#200812' },
  { ground: '#2440e0', a: '#ff6b3d', b: '#f7bfd2', paper: '#ece7d8', dark: '#0a0e2e' },
  { ground: '#f8b617', a: '#dd3219', b: '#26206b', paper: '#fff0c9', dark: '#1a1030' },
  { ground: '#14614a', a: '#f4ab0c', b: '#f2643f', paper: '#f4e8cb', dark: '#06231b' },
  { ground: '#f4b8c6', a: '#cb1733', b: '#1d5a50', paper: '#ffece8', dark: '#2b0813' },
  { ground: '#5c1537', a: '#ff5b3a', b: '#f5c451', paper: '#f8e0d5', dark: '#1e0612' },
  { ground: '#0f7f8c', a: '#ffd23f', b: '#ef476f', paper: '#e6f0e4', dark: '#04262b' },
] as const satisfies Palette[];

const [, blue, , , , maroon, teal] = PALETTES;
/** Some of the inks as a printer tries them on the edge of a sheet, before the poster is on it. */
export const INK_STRIP = [blue.ground, blue.a, maroon.b, teal.ground, maroon.ground, maroon.paper];

/** All dates of a series end in the same twelve digits (`idIn` in the API), so every page that knows one of them prints the poster of all. */
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-(?<series>[\da-f]{12})$/i;
const sheetOf = (seed: string) => UUID.exec(seed)?.groups?.series ?? seed;

/** FNV-1a: stable across server and browser. */
const hash = (text: string): number => {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  // FNV's low bits barely move between similar ids, and those are the bits a modulo reads
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d) >>> 0;
  return (value ^ (value >>> 13)) >>> 0;
};

export const paletteFor = (seed: string): Palette => {
  return PALETTES[hash(`${sheetOf(seed)}:ink`) % PALETTES.length]!;
};

const luminance = (hex: string): number => {
  const channel = (at: number) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

/** WCAG contrast ratio of two `#rrggbb` colours. */
export const contrast = (a: string, b: string): number => {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].toSorted((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/** The ink for a name set straight on the ground colour, which is light in some palettes and dark in others. */
export const onGround = ({ ground, paper, dark }: Palette): string => {
  return contrast(paper, ground) > contrast(dark, ground) ? paper : dark;
};

export const pick = (seed: string, count: number): number => {
  return hash(`${sheetOf(seed)}:art`) % count;
};

/** Mulberry32. */
export const randomFrom = (seed: string): (() => number) => {
  let state = hash(sheetOf(seed));
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Largest size, in % of the container's width, at which a name fits the box. Works from an average glyph width, so no measuring. */
export const fitType = (
  name: string,
  box: { width: number; height: number; max: number; glyph: number; leading: number },
): number => {
  const words = name.split(/\s+/);
  for (let size = box.max; size > 5; size -= 0.5) {
    const perLine = Math.floor(box.width / (size * box.glyph));
    if (words.some((word) => word.length > perLine)) {
      continue;
    }
    let lines = 1;
    let used = 0;
    for (const word of words) {
      const needed = used === 0 ? word.length : used + 1 + word.length;
      if (needed > perLine) {
        lines++;
      }
      used = needed > perLine ? word.length : needed;
    }
    if (lines * size * box.leading <= box.height) {
      return size;
    }
  }
  return 5;
};
