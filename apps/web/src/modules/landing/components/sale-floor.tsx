'use client';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useReducer,
  useState,
} from 'react';
import { Button } from '@/common/components/button';
import { Queue } from '@/common/components/queue';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { BUTTON_TONE } from '@/common/constants/looks';
import { formatCountdown, formatPrice, plural } from '@/common/helpers/format';
import { priceColours } from '@/common/helpers/price-colours';
import { boxAround, placeSections, seatPosition } from '@/common/helpers/seat-geometry';
import { useEvery } from '@/common/hooks/use-every';
import { useShow } from '@/modules/landing/components/show';
import {
  HOLD_SECONDS,
  HOUSE,
  MOST_SEATS,
  SECTIONS,
} from '@/modules/landing/constants/example-house';
import {
  EXAMPLE_SALE_ACTION,
  EXAMPLE_SALE_NEWS,
  EXAMPLE_SALE_STAGE,
  EXAMPLE_SEAT,
} from '@/modules/landing/constants/sale';
import { openSale, seatsThat, sell } from '@/modules/landing/helpers/sale';
import { useVisible } from '@/modules/landing/hooks/use-visible';
import type { Seat } from '@/modules/landing/types/components';
import type { Sale } from '@/modules/landing/types/helpers';

const RIVAL_MS = 850;
const PLACED = placeSections(HOUSE)!;
const STAGE = HOUSE.stage!;
const BOX = boxAround([
  ...PLACED.flatMap(({ outline }) => outline),
  { x: 0, y: STAGE.y - STAGE.depth / 2 },
]);
const COLOURS = priceColours(SECTIONS);
// Browsers and Node may differ in the last digit of sin and cos, which would break hydration
const round = (value: number) => Math.round(value * 100) / 100;
const SEATS = PLACED.flatMap(({ id, rows, placement }) => {
  const { name, priceMinor } = SECTIONS.find((section) => section.id === id)!;
  return rows.flatMap((row, r) =>
    Array.from({ length: row.seats }, (_, seat) => {
      const { x, y, rotation } = seatPosition(placement, rows, r, seat);
      return {
        section: name,
        row: row.label,
        number: seat + 1,
        priceMinor,
        colour: COLOURS[id]!,
        at: `translate(${round(x)} ${round(y)}) rotate(${round((rotation * 180) / Math.PI)})`,
        x,
      };
    }),
  );
});
const ROWS = [...Map.groupBy(SEATS.keys(), (i) => SEATS[i]!.row).values()];
const nameOf = ({ row, number }: Seat) => `Row ${row}, seat ${number}`;

/** The seat an arrow key leads to: along the row, or the nearest one in the next row. */
const neighbour = (from: number, key: string): number | undefined => {
  const row = ROWS.findIndex((seats) => seats.includes(from));
  const nearest = (seats: number[] | undefined) =>
    seats?.toSorted(
      (a, b) => Math.abs(SEATS[a]!.x - SEATS[from]!.x) - Math.abs(SEATS[b]!.x - SEATS[from]!.x),
    )[0];
  switch (key) {
    case KEYBOARD_KEY.ARROW_LEFT:
      return ROWS[row]!.find((seat) => seat === from - 1);
    case KEYBOARD_KEY.ARROW_RIGHT:
      return ROWS[row]!.find((seat) => seat === from + 1);
    case KEYBOARD_KEY.ARROW_UP:
      return nearest(ROWS[row - 1]);
    case KEYBOARD_KEY.ARROW_DOWN:
      return nearest(ROWS[row + 1]);
    default:
      return undefined;
  }
};

export const SaleFloor = ({ children }: { children: ReactNode }) => {
  const { name, setSeat } = useShow();
  const [sale, act] = useReducer(sell, undefined, openSale);
  const [reached, setReached] = useState(24);
  const [floor, visible] = useVisible<HTMLDivElement>();
  const mine = seatsThat(sale, EXAMPLE_SEAT.YOURS);
  const left = seatsThat(sale, EXAMPLE_SEAT.FREE).length;

  useEvery(RIVAL_MS, visible && left > 0, () =>
    act({ type: EXAMPLE_SALE_ACTION.RIVAL_BUYS, random: Math.random() }),
  );
  useEvery(1_000, visible && sale.stage === EXAMPLE_SALE_STAGE.HELD, () =>
    act({ type: EXAMPLE_SALE_ACTION.SECOND_PASSED }),
  );

  const move = (event: KeyboardEvent<SVGGElement>, from: number) => {
    if (event.key === KEYBOARD_KEY.ENTER || event.key === KEYBOARD_KEY.SPACE) {
      event.preventDefault();
      return act({ type: EXAMPLE_SALE_ACTION.TOGGLE_SEAT, seat: from });
    }
    const to = neighbour(from, event.key);
    if (to === undefined) {
      return;
    }
    event.preventDefault();
    setReached(to);
    event.currentTarget.ownerSVGElement?.querySelector<SVGGElement>(`[data-seat="${to}"]`)?.focus();
  };

  const pay = () => {
    act({ type: EXAMPLE_SALE_ACTION.PAY });
    setSeat(SEATS[mine[0]!]!);
  };

  return (
    <div
      ref={floor}
      className="grid gap-x-20 gap-y-8 lg:grid-cols-[minmax(0,1fr)_27rem] lg:grid-rows-[auto_1fr]"
    >
      <div>{children}</div>
      <svg
        viewBox={`${round(BOX.left - 0.4)} ${round(BOX.top - 0.2)} ${round(BOX.right - BOX.left + 0.8)} ${round(BOX.bottom - BOX.top + 0.6)}`}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- no HTML tag groups the parts of an SVG
        role="group"
        aria-label={`Example seats for ${name}. Move with the arrow keys, choose with Enter.`}
        className="w-full overflow-visible lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-[46rem]"
      >
        <rect
          x={STAGE.x - STAGE.width / 2}
          y={STAGE.y - STAGE.depth / 2}
          width={STAGE.width}
          height={STAGE.depth}
          rx="0.25"
          className="fill-lifted"
        />
        <text
          x="0"
          y={STAGE.y + 0.17}
          textAnchor="middle"
          fontSize="0.5"
          className="fill-mute font-semibold"
          aria-hidden
        >
          Stage
        </text>
        {SEATS.map((seat, i) => {
          const state = sale.seats[i]!;
          return (
            <g
              key={i}
              data-seat={i}
              data-state={state}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a <button> cannot be drawn inside an SVG
              role="button"
              tabIndex={i === reached ? 0 : -1}
              aria-label={`${nameOf(seat)}, ${formatPrice(seat.priceMinor, 'INR')}${state === EXAMPLE_SEAT.TAKEN ? ', taken' : ''}`}
              aria-pressed={state === EXAMPLE_SEAT.YOURS}
              aria-disabled={
                state === EXAMPLE_SEAT.TAKEN || sale.stage !== EXAMPLE_SALE_STAGE.CHOOSING
              }
              transform={seat.at}
              className="land-seat"
              style={{ '--seat': seat.colour } as CSSProperties}
              onClick={() => {
                setReached(i);
                act({ type: EXAMPLE_SALE_ACTION.TOGGLE_SEAT, seat: i });
              }}
              onKeyDown={(event) => move(event, i)}
            >
              <rect x="-0.5" y="-0.6" width="1" height="1.2" fill="transparent" />
              <rect
                x="-0.41"
                y="-0.41"
                width="0.82"
                height="0.82"
                rx="0.2"
                className="land-seat-face"
              />
              <path d="M-0.14 -0.14L0.14 0.14M0.14 -0.14L-0.14 0.14" className="land-seat-cross" />
              <path d="M-0.19 0.01L-0.05 0.15L0.2 -0.14" className="land-seat-tick" />
            </g>
          );
        })}
      </svg>

      <div className="grid min-h-[17.5rem] content-end lg:min-h-[26rem]">
        <Counter sale={sale} left={left} mine={mine} act={act} onPay={pay} />
      </div>
    </div>
  );
};

const Counter = ({
  sale,
  left,
  mine,
  act,
  onPay,
}: {
  sale: Sale;
  left: number;
  mine: number[];
  act: (action: {
    type:
      | typeof EXAMPLE_SALE_ACTION.HOLD
      | typeof EXAMPLE_SALE_ACTION.RELEASE
      | typeof EXAMPLE_SALE_ACTION.START_AGAIN;
  }) => void;
  onPay: () => void;
}) => {
  const total = formatPrice(
    mine.reduce((sum, i) => sum + SEATS[i]!.priceMinor, 0),
    'INR',
  );
  if (sale.stage === EXAMPLE_SALE_STAGE.HELD) {
    return (
      <>
        <p className="text-lg font-bold">Held for you</p>
        <p
          role="timer"
          className={`display figures mt-1 text-[6.5rem] lg:text-[8.5rem] ${sale.secondsLeft <= 5 ? 'text-alert' : ''}`}
        >
          {formatCountdown(sale.secondsLeft)}
        </p>
        <Queue total={HOLD_SECONDS} left={sale.secondsLeft} className="mt-3" />
        <p className="mt-4 leading-snug text-mute">
          Nobody else can take {mine.length === 1 ? 'this seat' : 'these seats'} now. Real sales
          give minutes, not {HOLD_SECONDS} seconds.
        </p>
        <Button tone={BUTTON_TONE.PRIMARY} className="mt-5 w-full" onClick={onPay}>
          Pay {total}, pretend money
        </Button>
        <button
          type="button"
          className="mt-2 min-h-11 font-semibold text-mute hover:text-ink"
          onClick={() => act({ type: EXAMPLE_SALE_ACTION.RELEASE })}
        >
          Let {mine.length === 1 ? 'it' : 'them'} go
        </button>
      </>
    );
  }
  if (sale.stage === EXAMPLE_SALE_STAGE.PAID) {
    return (
      <>
        <p className="display text-[3.5rem] lg:text-[4.5rem]">
          {mine.length === 1
            ? `${nameOf(SEATS[mine[0]!]!)} is yours`
            : `${mine.length} seats are yours`}
        </p>
        <output className="mt-4 block text-lg text-mute">Paid, and out of everyone's reach.</output>
        <a href="#ticket" className="btn mt-6 w-full" data-tone="rani">
          See your ticket
        </a>
      </>
    );
  }
  if (left === 0 && mine.length === 0) {
    return (
      <>
        <p className="display text-[4.5rem] lg:text-[6rem]">Sold out</p>
        <output className="mt-4 block text-lg text-mute">Everyone else was quicker.</output>
        <Button
          className="mt-6 w-full"
          onClick={() => act({ type: EXAMPLE_SALE_ACTION.START_AGAIN })}
        >
          Open the sale again
        </Button>
      </>
    );
  }
  return (
    <>
      <p className="display figures text-[6.5rem] lg:text-[8.5rem]" aria-hidden>
        {left}
      </p>
      <p className="mt-1 text-lg font-bold">
        {plural(left, 'seat').replace(/^\S+ /, '')} left, and going
      </p>
      <Queue total={HOUSE.seatCount} left={left} className="mt-4" />
      <output
        className={`mt-4 block min-h-[2.75em] leading-snug ${sale.news ? 'text-alert' : 'text-mute'}`}
      >
        <News sale={sale} count={mine.length} />
      </output>
      <Button
        tone={BUTTON_TONE.PRIMARY}
        className="mt-3 w-full"
        disabled={mine.length === 0}
        onClick={() => act({ type: EXAMPLE_SALE_ACTION.HOLD })}
      >
        {mine.length === 0 ? 'Pick a seat first' : `Hold ${plural(mine.length, 'seat')}, ${total}`}
      </Button>
    </>
  );
};

const News = ({ sale, count }: { sale: Sale; count: number }) => {
  if (sale.news === EXAMPLE_SALE_NEWS.TIME_RAN_OUT) {
    return 'Time ran out, so your seats went back. The next buyer is already on them.';
  }
  if (sale.news === EXAMPLE_SALE_NEWS.SOMEBODY_WAS_FASTER) {
    return 'Someone just took a seat you picked. Hold them sooner.';
  }
  if (count === MOST_SEATS) {
    return `${MOST_SEATS} seats is the most for one buyer here.`;
  }
  return count > 0
    ? 'Picked is not held. Someone else can still take it.'
    : 'The other buyers are made up. The rules are the real ones.';
};
