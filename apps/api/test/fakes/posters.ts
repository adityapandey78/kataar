import sharp from 'sharp';

/** What organizers send: posters, flyers, photos lying down, phone stories, and one from a chat that is far too small. */
const SHAPES = [
  [1200, 1500],
  [1080, 1080],
  [1600, 900],
  [1080, 1920],
  [420, 560],
] as const;

const stage = (width: number, height: number, hue: number): string => {
  const beams = Array.from({ length: 6 }, (_, i) => {
    const x = (width * (i + 0.5)) / 6;
    return `<path d="M${x} 0 L${x - width * 0.2} ${height} L${x + width * 0.16} ${height}z" fill="hsl(${hue + i * 14} 90% 65%)" opacity=".28"/>`;
  });
  const heads = Array.from(
    { length: 34 },
    (_, i) =>
      `<circle cx="${(width * i) / 33}" cy="${height * (0.9 + 0.03 * Math.sin(i * 2.4))}" r="${width / 38}"/>`,
  );
  return `<rect width="100%" height="100%" fill="hsl(${hue} 60% 9%)"/>${beams.join('')}<g fill="#050308">${heads.join('')}<rect y="${height * 0.91}" width="100%" height="20%"/></g>`;
};

const hills = (width: number, height: number, hue: number): string => {
  const ridge = (level: number, light: number) => {
    const points = Array.from(
      { length: 13 },
      (_, i) => `${(width * i) / 12},${height * (level + 0.07 * Math.sin(i * 1.7 + level * 9))}`,
    );
    return `<polygon points="0,${height} ${points.join(' ')} ${width},${height}" fill="hsl(${hue} 35% ${light}%)"/>`;
  };
  return `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="hsl(${hue + 20} 70% 32%)"/><stop offset="1" stop-color="hsl(${hue + 60} 85% 68%)"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#sky)"/><circle cx="${width * 0.68}" cy="${height * 0.5}" r="${width * 0.1}" fill="#fff4d6"/>${ridge(0.6, 34)}${ridge(0.7, 24)}${ridge(0.82, 13)}`;
};

const flyer = (width: number, height: number, hue: number): string => {
  const rings = Array.from(
    { length: 7 },
    (_, i) =>
      `<circle cx="${width / 2}" cy="${height * 0.62}" r="${(width * (7 - i)) / 15}" fill="hsl(${hue + (i % 2) * 180} 75% ${i % 2 ? 58 : 36}%)"/>`,
  );
  return `<rect width="100%" height="100%" fill="hsl(${hue + 180} 55% 24%)"/>${rings.join('')}`;
};

const SCENES = [stage, hills, flyer];

/** A picture that looks like an organizer's own, always the same for the same event. Made up, like everything in the demo. */
export const drawPoster = (nth: number, name: string, place: string): Promise<Buffer> => {
  const [width, height] = SHAPES[nth % SHAPES.length]!;
  const hue = (nth * 137) % 360;
  const scene = SCENES[nth % SCENES.length]!(width, height, hue);
  const size = Math.min(width / 9, height / 9);
  const lines = inLines(name, Math.floor(width / size / 0.62));
  const top = height * 0.12 + size;
  const words = lines
    .map(
      (line, i) =>
        `<text x="${width / 2}" y="${top + i * size * 1.05}" font-size="${size}">${escaped(line)}</text>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${scene}
    <g fill="#fff" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="800">${words}
    <text x="${width / 2}" y="${height * 0.94}" font-size="${size * 0.45}" font-weight="600">${escaped(place)}</text></g></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
};

const inLines = (text: string, letters: number): string[] => {
  return text.split(' ').reduce<string[]>((lines, word) => {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= letters) {
      return [...lines.slice(0, -1), `${last} ${word}`];
    }
    return [...lines, word];
  }, []);
};

const escaped = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
