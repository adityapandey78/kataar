import type { CSSProperties } from 'react';

// Flat print, like the posters, but of no event: nothing here should look like something to buy.

const PAPER = '#f8f3ea';
const DARK = '#1e0612';
const BARS = [5, 2, 3, 7, 2, 4, 2, 6, 3, 2, 5, 3];

/** Two tickets in a hand. The front one lifts when the choice is pointed at. */
export const TicketArt = () => {
  return (
    <svg viewBox="0 0 400 360" className="size-full overflow-visible">
      <g
        className="first-ticket"
        style={{ '--lean': '-13deg', '--lift': '-18deg' } as CSSProperties}
      >
        <Ticket sky="#2440e0" sun="#ffb321" hill="#14614a" />
      </g>
      <g className="first-ticket" style={{ '--lean': '7deg', '--lift': '12deg' } as CSSProperties}>
        <Ticket sky="#ffb321" sun="#e5371f" hill="#5c1537" />
      </g>
    </svg>
  );
};

const Ticket = ({ sky, sun, hill }: { sky: string; sun: string; hill: string }) => {
  return (
    <>
      {/* Bitten on both sides where the stub tears off */}
      <path
        d="M112 20H288Q296 20 296 28V226A13 13 0 0 0 296 252V332Q296 340 288 340H112Q104 340 104 332V252A13 13 0 0 0 104 226V28Q104 20 112 20Z"
        fill={PAPER}
      />
      <clipPath id={`sky-${sky.slice(1)}`}>
        <path d="M118 34H282V214H118Z" />
      </clipPath>
      <g clipPath={`url(#sky-${sky.slice(1)})`}>
        <path d="M118 34H282V214H118Z" fill={sky} />
        <circle cx="216" cy="138" r="52" fill={sun} />
        <path d="M100 190Q150 130 206 180T310 160V230H100Z" fill={hill} />
      </g>
      <path
        d="M124 239H276"
        stroke={DARK}
        strokeWidth="4"
        strokeDasharray="0 10"
        strokeLinecap="round"
      />
      {BARS.map((width, i) => (
        <rect key={i} x={128 + i * 12.4} y="268" width={width} height="50" fill={DARK} />
      ))}
    </>
  );
};

const ROWS = [8, 9, 10, 11, 12];
/** Which seats are still free, by place in the drawing. They fill one by one when the choice is pointed at. */
const FREE = [42, 33, 46, 21, 38, 29, 49, 35, 14, 44];
// Browsers and Node may differ in the last digit of sin and cos, which would break hydration
const round = (value: number) => Math.round(value * 10) / 10;

const SEATS = ROWS.flatMap((seats, row) => {
  const radius = 200 + row * 50;
  return Array.from({ length: seats }, (_, i) => {
    const angle = (i - (seats - 1) / 2) * (35 / radius);
    return {
      x: round(200 + radius * Math.sin(angle)),
      y: round(-88 + radius * Math.cos(angle)),
      turn: round((-angle * 180) / Math.PI),
    };
  });
});

/** A room filling up, seen from above: the thing an organizer watches. */
export const SeatsArt = () => {
  return (
    <svg viewBox="0 0 400 360" className="size-full overflow-visible">
      <path d="M92 22H308L290 66H110Z" fill={PAPER} />
      {SEATS.map(({ x, y, turn }, i) => {
        const place = FREE.indexOf(i);
        return (
          <rect
            key={i}
            x="-13"
            y="-13"
            width="26"
            height="26"
            rx="7"
            transform={`translate(${x} ${y}) rotate(${turn})`}
            fill={PAPER}
            className={place < 0 ? undefined : 'first-seat'}
            style={place < 0 ? undefined : ({ '--i': place } as CSSProperties)}
          />
        );
      })}
    </svg>
  );
};
