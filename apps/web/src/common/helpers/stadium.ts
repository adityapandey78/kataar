const BLOCKS = 24;
const TIERS = [
  { tier: 'Lower', radius: 72, rows: 20 },
  { tier: 'Club', radius: 100, rows: 14 },
  { tier: 'Upper', radius: 121, rows: 38 },
];
export const FIELD_RADIUS = 66;

/** An example cricket ground of 50,544 seats: three tiers of 24 blocks around the field. */
export const stadiumBlocks = () => {
  return TIERS.flatMap(({ tier, radius, rows }) =>
    Array.from({ length: BLOCKS }, (_, block) => {
      const rotation = (block * 360) / BLOCKS;
      const angle = (rotation * Math.PI) / 180;
      return {
        tier,
        block: block + 1,
        placement: {
          x: -Math.sin(angle) * radius,
          y: Math.cos(angle) * radius,
          rotation,
          curveRadius: radius,
        },
        rows: Array.from({ length: rows }, (__, row) => ({
          label: String(row + 1),
          seats: Math.floor((2 * Math.PI * (radius + row * 1.2)) / BLOCKS - 1.6),
        })),
      };
    }),
  );
};
