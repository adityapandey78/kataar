import { SEAT_DRAWING } from '@/common/helpers/seat-geometry';

/**
 * Kataar's own icons, cut from the stroke of the house line. The stroke is 2.5 of 20 and is the module of every drawing: edges
 * lie on whole modules, ends are flat, corners are sharp, and what matters most is solid.
 * At 24px a stroke is 3px wide with 3px of air, as in the line itself. Use 16 in small text, 20 beside text and in buttons, 24 alone.
 *
 * They take the colour of the text and are hidden from screen readers, so the words beside them, or the button's label, must say it all.
 */
const draw =
  (strokes: string, solid?: string) =>
  ({ className = 'size-5' }: { className?: string }) => {
    return (
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className={`shrink-0 ${className}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        {solid && <path d={solid} fill="currentColor" stroke="none" fillRule="evenodd" />}
        <path d={strokes} />
      </svg>
    );
  };

export type Icon = ReturnType<typeof draw>;

// Places in the organizer app
export const Poster = draw(
  'M3.75 1.25h12.5v17.5H3.75z',
  'M6.25 8.75a3.75 3.75 0 0 1 7.5 0zM5 11.25h10v6.25H5zM7.5 13.75v2.5h5v-2.5z',
);
export const Receipt = draw(
  'M3.75 17.5V1.25h12.5V17.5l-3.125-2.5L10 17.5 6.875 15zM7.5 6.25h5M7.5 11.25h5',
);
export const Rupee = draw(
  'M3.75 3.75h12.5M3.75 8.125h12.5M5 3.75h3.5a4.2 4.2 0 0 1 0 8.4H4.5l8 6.5',
);
export const People = draw(
  'M1.5 17.5v-.6a5.4 5.4 0 0 1 10.8 0v.6M14.5 12.2a4.6 4.6 0 0 1 4 4.6v.7',
  'M3.65 6.25a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0-6.5 0M12.25 7.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
);

// Facts
export const Calendar = draw(
  'M3.75 5h12.5v11.25H3.75zM6.25 1.25v2.5M13.75 1.25v2.5',
  'M2.5 3.75h15v5h-15zM11.25 11.25h2.5v2.5h-2.5z',
);
export const Pin = draw(
  'M10 18 4.9 11.6a6.5 6.5 0 1 1 10.2 0z',
  'M8 7.6a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
);
export const Seat = draw(SEAT_DRAWING.strokes, SEAT_DRAWING.solid);
export const Clock = draw('M2.5 10a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0M10 5v5.6h4');
export const Ticket = draw(
  'M1.25 3.75h17.5V7.5a2.5 2.5 0 0 0 0 5v3.75H1.25V12.5a2.5 2.5 0 0 0 0-5zM11.25 6.25v2.5M11.25 11.25v2.5',
);

// Actions
export const Plus = draw('M10 2.5v15M2.5 10h15');
export const Minus = draw('M2.5 10h15');
export const Whole = draw(
  'M7.5 3.75H3.75V7.5M12.5 3.75h3.75V7.5M16.25 12.5v3.75H12.5M7.5 16.25H3.75V12.5',
);
export const Cross = draw('m4 4 12 12M16 4 4 16');
export const Tick = draw('m2.5 10.5 5 5 10-11');
export const Back = draw('M9.75 3.75 3.5 10l6.25 6.25M4 10h14');
export const Next = draw('m7.5 4 6 6-6 6');
export const Search = draw(
  'M2.5 8.25a5.75 5.75 0 1 0 11.5 0a5.75 5.75 0 1 0-11.5 0M12.5 12.5 18 18',
);
export const Filter = draw('M2.5 5h15M5 10h10M7.5 15h5');
export const Edit = draw('m3.6 16.4.9-4.4 8.4-8.4 3.5 3.5L8 15.5z');
export const Copy = draw('M8.75 8.75h7.5v7.5h-7.5zM12.5 3.75H3.75v8.75');
export const Share = draw('M10 12.5V2.5M5.6 6.9 10 2.5l4.4 4.4M3.75 10v6.25h12.5V10');
const HEART = 'M10 16.5 3.4 9.7a3.9 3.9 0 0 1 5.5-5.5L10 5.3l1.1-1.1a3.9 3.9 0 0 1 5.5 5.5z';
export const Heart = draw(HEART);
export const HeartFull = draw(HEART, HEART);
export const Download = draw('M10 1.25v9.5M5.6 6.6l4.4 4.4 4.4-4.4M3.75 12.5v3.75h12.5V12.5');
export const Return = draw('M7.75 2.5 3.5 6.75 7.75 11M4 6.75h7.5a4.75 4.75 0 0 1 0 9.5H5');
export const Rope = draw(
  'M3.75 5v12.5M16.25 5v12.5M.6 17.5h6.3M13.1 17.5h6.3M3.75 7.5c2 6 10.5 6 12.5 0',
  'M1.25 3.1a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M13.75 3.1a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
);
export const Open = draw('M8.75 3.75h-5v12.5h12.5v-5M11.25 3.75h5v5M16 4 8.75 11.25');
export const Trash = draw('M2.5 5h15M7.5 2.5h5M4.75 5l.75 11.25h9L15.25 5M10 8.75v5');
export const Mail = draw('M2.5 4.4h15v11.2h-15zM3 5.5l7 5.5 7-5.5');
export const Key = draw('M2.5 13.5a4 4 0 1 0 8 0a4 4 0 1 0-8 0M9.4 10.6 17 3M12.5 7.5l3.25 3.25');
export const Code = draw(
  'M2.5 2.5h5v5h-5zM12.5 2.5h5v5h-5zM2.5 12.5h5v5h-5z',
  'M11.25 11.25h2.5v2.5h-2.5zM16.25 11.25h2.5v2.5h-2.5zM13.75 13.75h2.5v2.5h-2.5zM11.25 16.25h2.5v2.5h-2.5zM16.25 16.25h2.5v2.5h-2.5z',
);
export const Settings = draw(
  'M1.25 6.25h17.5M1.25 13.75h17.5',
  'M11.25 2.5h3.75v7.5h-3.75zM5 10h3.75v7.5H5z',
);
export const Swap = draw('M1.25 7.5H15l-5-5M18.75 12.5H5l5 5');
export const Leave = draw('M9 3.75H3.75v12.5H9M7.5 10h9M12.5 5.25 17.25 10l-4.75 4.75');
export const Bell = draw(
  'M4.25 14.5V8.75a5.75 5.75 0 0 1 11.5 0v5.75M1.25 15h17.5',
  'M8.75 0h2.5v3h-2.5zM7.5 17.5h5V20h-5z',
);
export const Play = draw('', 'M4.375 1.25 18.75 10 4.375 18.75z');
export const Pause = draw('', 'M3.75 2.5h5v15h-5zM11.25 2.5h5v15h-5z');
export const SoundOn = draw('M13.75 7.5v5M18.75 5v10', 'M0 7.5h3.75L10 2.5v15l-6.25-5H0z');
export const SoundOff = draw('m13 7.25 5.5 5.5m0-5.5L13 12.75', 'M0 7.5h3.75L10 2.5v15l-6.25-5H0z');

// States
export const Alert = draw(
  '',
  'M10 1.25 19.4 18H.6zM8.75 7.5h2.5v4.375h-2.5zM8.75 13.125h2.5v2.5h-2.5z',
);
export const Info = draw(
  '',
  'M1.25 10a8.75 8.75 0 1 0 17.5 0a8.75 8.75 0 1 0-17.5 0M8.75 5h2.5v2.5h-2.5zM8.75 8.75h2.5V15h-2.5z',
);
export const Help = draw(
  '',
  'M1.25 10a8.75 8.75 0 1 0 17.5 0a8.75 8.75 0 1 0-17.5 0M6.5 7.6a3.5 3.5 0 1 1 4.625 3.314V12h-2.25V8.85H10a1.25 1.25 0 1 0-1.25-1.25zM8.875 13.4h2.25v2.25h-2.25z',
);
export const Offline = draw('M2.5 17.5v-5M7.5 17.5v-10M11.75 3.5l6 6m0-6-6 6');

// Categories
export const Music = draw(
  'M6.75 15.5V5.5M16.25 13.5v-10',
  'M5.5 4 17.5 1.25V6.25L5.5 9zM1.75 15.5a3.1 2.75 0 1 0 6.25 0a3.1 2.75 0 1 0-6.25 0M11.25 13.5a3.1 2.75 0 1 0 6.25 0a3.1 2.75 0 1 0-6.25 0',
);
export const Comedy = draw(
  'M2.5 10a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0M7.5 6.25v2.5M12.5 6.25v2.5',
  'M5.75 10.5h8.5a4.25 4.25 0 0 1-8.5 0z',
);
export const Theatre = draw(
  'M1.25 3.75h17.5',
  'M2.5 4h6.25c0 5-1.75 7.5-3.75 8.5.6 1.9.6 3.4.25 5.5H2.5zM17.5 4h-6.25c0 5 1.75 7.5 3.75 8.5-.6 1.9-.6 3.4-.25 5.5h2.75z',
);
export const Dance = draw(
  'M3 3.5 7.5 8h5L17.5 6M10 7.5v5L6 18.5M10 12l5 1.5v5',
  'M8.75 3.25a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0-4.5 0',
);
export const Sports = draw(
  'm11 9 6-6',
  'M2 14.5 9.4 7.1l3.5 3.5L5.5 18zM12.5 15.25a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0',
);
export const Festivals = draw(
  'M1 4c4 4.5 14 4.5 18 0',
  'M2 6h5.25l-2 8.75zM7.25 7.25h5.5L10 17.5zM12.75 7.25 18 6l-3.25 8.75z',
);
export const Workshops = draw(
  'M2.75 15.25a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12.25 15.25a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M6.6 13.2 14 1.75M13.4 13.2 6 1.75',
);
export const Talks = draw(
  'M2.5 3.75h15v10H10L6.25 17.5v-3.75H2.5zM6.25 7.5V10M10 6.25v5M13.75 7.5V10',
);
export const Nightlife = draw(
  'M10 0v4.5M3.75 11.25a6.25 6.25 0 1 0 12.5 0a6.25 6.25 0 1 0-12.5 0',
  'M7.5 7.5H10V10H7.5zM10 10h2.5v2.5H10zM7.5 12.5H10V15H7.5z',
);
export const Outdoors = draw(
  'M1.75 16.25h16.5',
  'M0 17.5 7 5l3.5 6.25L13 7.5l7 10zM14.5 3.75a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0',
);
export const Food = draw(
  'M5.6 1.25v17.5M2.5 1.25V5a3.1 3.1 0 0 0 6.2 0V1.25M14.5 1.25v17.5',
  'M13.25 1.25h.75a4 6 0 0 1 4 6v5h-4.75z',
);
export const Exhibitions = draw(
  'M2.5 6.75h15v10.75h-15zM5.5 6 10 1.75 14.5 6',
  'M5.5 15 9 10l2.25 3 1-1.25L14.5 15z',
);
export const Other = draw(
  '',
  'M2.5 2.5h6.25a6.25 6.25 0 0 1-6.25 6.25zM11.25 5.625a3.125 3.125 0 1 0 6.25 0a3.125 3.125 0 1 0-6.25 0M2.5 11.25h6.25v6.25H2.5zM14.375 11.25l3.125 6.25h-6.25z',
);
