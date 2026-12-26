import type { CSSProperties } from 'react';

// Of no event: nothing here should look like something to buy.

const PAPER = '#f8f3ea';
const DARK = '#1e0612';
const BAR_WIDTHS = [5, 2, 3, 7, 2, 4, 2, 6, 3, 2, 5, 3];

export const TicketArt = () => (
  <svg viewBox="0 0 400 360" className="size-full overflow-visible">
    <g className="first-ticket" style={{ '--lean': '-13deg', '--lift': '-18deg' } as CSSProperties}>
      <Ticket sky="#2440e0" sun="#ffb321" hill="#14614a" />
    </g>
    <g className="first-ticket" style={{ '--lean': '7deg', '--lift': '12deg' } as CSSProperties}>
      <Ticket sky="#ffb321" sun="#e5371f" hill="#5c1537" />
    </g>
  </svg>
);

const Ticket = ({ sky, sun, hill }: { sky: string; sun: string; hill: string }) => (
  <>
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
    {BAR_WIDTHS.map((width, index) => (
      <rect key={index} x={128 + index * 12.4} y="268" width={width} height="50" fill={DARK} />
    ))}
  </>
);

const SEATS_IN_ROWS = [8, 9, 10, 11, 12];
const FREE_SEATS = [42, 33, 46, 21, 38, 29, 49, 35, 14, 44];
// Browsers and Node may differ in the last digit of sin and cos, which would break hydration
const round = (value: number) => Math.round(value * 10) / 10;

const SEATS = SEATS_IN_ROWS.flatMap((seatCount, rowIndex) => {
  const radius = 200 + rowIndex * 50;
  return Array.from({ length: seatCount }, (_, seatIndex) => {
    const angle = (seatIndex - (seatCount - 1) / 2) * (35 / radius);
    return {
      x: round(200 + radius * Math.sin(angle)),
      y: round(-88 + radius * Math.cos(angle)),
      rotation: round((-angle * 180) / Math.PI),
    };
  });
});

export const SeatsArt = () => (
  <svg viewBox="0 0 400 360" className="size-full overflow-visible">
    <path d="M92 22H308L290 66H110Z" fill={PAPER} />
    {SEATS.map(({ x, y, rotation }, index) => {
      const fillOrder = FREE_SEATS.indexOf(index);
      const isFree = fillOrder >= 0;
      return (
        <rect
          key={index}
          x="-13"
          y="-13"
          width="26"
          height="26"
          rx="7"
          transform={`translate(${x} ${y}) rotate(${rotation})`}
          fill={PAPER}
          className={isFree ? 'first-seat' : undefined}
          style={isFree ? ({ '--i': fillOrder } as CSSProperties) : undefined}
        />
      );
    })}
  </svg>
);
