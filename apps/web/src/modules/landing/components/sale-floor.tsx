'use client';
import { type CSSProperties, type KeyboardEvent, type ReactNode, useState } from 'react';
import { CURRENCY } from '@/common/constants/currency';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { formatPrice } from '@/common/helpers/format';
import { priceColours } from '@/common/helpers/price-colours';
import { boxAround, placeSections, seatPosition } from '@/common/helpers/seat-geometry';
import { SaleCounter } from '@/modules/landing/components/sale-counter';
import { useShow } from '@/modules/landing/components/show';
import { HOUSE, SECTIONS } from '@/modules/landing/constants/example-house';
import {
  EXAMPLE_SALE_ACTION,
  EXAMPLE_SALE_STAGE,
  EXAMPLE_SEAT,
} from '@/modules/landing/constants/sale';
import { nameSeat } from '@/modules/landing/helpers/seat-name';
import { useExampleSale } from '@/modules/landing/hooks/use-example-sale';
import { useVisible } from '@/modules/landing/hooks/use-visible';
import type { SeatButtonProps, SeatMapProps } from '@/modules/landing/types/components';

const PLACED_SECTIONS = placeSections(HOUSE)!;
const STAGE = HOUSE.stage!;
const HOUSE_BOX = boxAround([
  ...PLACED_SECTIONS.flatMap(({ outline }) => outline),
  { x: 0, y: STAGE.y - STAGE.depth / 2 },
]);
const SECTION_COLOURS = priceColours(SECTIONS);
// Browsers and Node may differ in the last digit of sin and cos, which would break hydration
const round = (value: number) => Math.round(value * 100) / 100;
const SEATS = PLACED_SECTIONS.flatMap(({ id, rows, placement }) => {
  const { name, priceMinor } = SECTIONS.find((section) => section.id === id)!;
  return rows.flatMap((row, rowIndex) =>
    Array.from({ length: row.seats }, (_, seatIndex) => {
      const { x, y, rotation } = seatPosition(placement, rows, rowIndex, seatIndex);
      return {
        section: name,
        row: row.label,
        number: seatIndex + 1,
        priceMinor,
        colour: SECTION_COLOURS[id]!,
        transform: `translate(${round(x)} ${round(y)}) rotate(${round((rotation * 180) / Math.PI)})`,
        x,
      };
    }),
  );
});
const ROWS = [...Map.groupBy(SEATS.keys(), (index) => SEATS[index]!.row).values()];
const VIEW_BOX = [
  HOUSE_BOX.left - 0.4,
  HOUSE_BOX.top - 0.2,
  HOUSE_BOX.right - HOUSE_BOX.left + 0.8,
  HOUSE_BOX.bottom - HOUSE_BOX.top + 0.6,
]
  .map(round)
  .join(' ');
const FIRST_FOCUSABLE_SEAT = 24;

export const SaleFloor = ({ children }: { children: ReactNode }) => {
  const { name, setSeat } = useShow();
  const [floorRef, isVisible] = useVisible<HTMLDivElement>();
  const { sale, yourSeats, freeCount, dispatch } = useExampleSale(isVisible);

  const pay = () => {
    dispatch({ type: EXAMPLE_SALE_ACTION.PAY });
    setSeat(SEATS[yourSeats[0]!]!);
  };

  return (
    <div
      ref={floorRef}
      className="grid gap-x-20 gap-y-8 lg:grid-cols-[minmax(0,1fr)_27rem] lg:grid-rows-[auto_1fr]"
    >
      <div>{children}</div>
      <SeatMap
        showName={name}
        sale={sale}
        onToggle={(seat) => dispatch({ type: EXAMPLE_SALE_ACTION.TOGGLE_SEAT, seat })}
      />
      <div className="grid min-h-[17.5rem] content-end lg:min-h-[26rem]">
        <SaleCounter
          sale={sale}
          yourSeats={yourSeats.map((index) => SEATS[index]!)}
          freeCount={freeCount}
          onHold={() => dispatch({ type: EXAMPLE_SALE_ACTION.HOLD })}
          onPay={pay}
          onRelease={() => dispatch({ type: EXAMPLE_SALE_ACTION.RELEASE })}
          onStartAgain={() => dispatch({ type: EXAMPLE_SALE_ACTION.START_AGAIN })}
        />
      </div>
    </div>
  );
};

const SeatMap = ({ showName, sale, onToggle }: SeatMapProps) => {
  // Tab reaches one seat of the map, and the arrow keys go on from there
  const [focusableSeat, setFocusableSeat] = useState(FIRST_FOCUSABLE_SEAT);

  const handleKeyDown = (event: KeyboardEvent<SVGGElement>, index: number) => {
    if (event.key === KEYBOARD_KEY.ENTER || event.key === KEYBOARD_KEY.SPACE) {
      event.preventDefault();
      onToggle(index);
      return;
    }
    const neighbour = findNeighbour(index, event.key);
    if (neighbour === undefined) {
      return;
    }
    event.preventDefault();
    setFocusableSeat(neighbour);
    event.currentTarget.ownerSVGElement
      ?.querySelector<SVGGElement>(`[data-seat="${neighbour}"]`)
      ?.focus();
  };

  return (
    <svg
      viewBox={VIEW_BOX}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- no HTML tag groups the parts of an SVG
      role="group"
      aria-label={`Example seats for ${showName}. Move with the arrow keys, choose with Enter.`}
      className="w-full overflow-visible lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-[46rem]"
    >
      <Stage />
      {SEATS.map((seat, index) => (
        <SeatButton
          key={index}
          seat={seat}
          index={index}
          state={sale.seats[index]!}
          isChoosing={sale.stage === EXAMPLE_SALE_STAGE.CHOOSING}
          isFocusable={index === focusableSeat}
          onPress={() => {
            setFocusableSeat(index);
            onToggle(index);
          }}
          onKeyDown={(event) => handleKeyDown(event, index)}
        />
      ))}
    </svg>
  );
};

const findNeighbour = (index: number, key: string): number | undefined => {
  const rowIndex = ROWS.findIndex((row) => row.includes(index));
  switch (key) {
    case KEYBOARD_KEY.ARROW_LEFT:
      return ROWS[rowIndex]!.find((seat) => seat === index - 1);
    case KEYBOARD_KEY.ARROW_RIGHT:
      return ROWS[rowIndex]!.find((seat) => seat === index + 1);
    case KEYBOARD_KEY.ARROW_UP:
      return findNearestSeat(index, ROWS[rowIndex - 1]);
    case KEYBOARD_KEY.ARROW_DOWN:
      return findNearestSeat(index, ROWS[rowIndex + 1]);
    default:
      return undefined;
  }
};

const findNearestSeat = (index: number, row: number[] | undefined): number | undefined => {
  const distanceTo = (seat: number) => Math.abs(SEATS[seat]!.x - SEATS[index]!.x);
  return row?.toSorted((a, b) => distanceTo(a) - distanceTo(b))[0];
};

const Stage = () => (
  <>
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
  </>
);

const SeatButton = ({
  seat,
  index,
  state,
  isChoosing,
  isFocusable,
  onPress,
  onKeyDown,
}: SeatButtonProps) => {
  const isTaken = state === EXAMPLE_SEAT.TAKEN;
  return (
    <g
      data-seat={index}
      data-state={state}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a <button> cannot be drawn inside an SVG
      role="button"
      tabIndex={isFocusable ? 0 : -1}
      aria-label={`${nameSeat(seat)}, ${formatPrice(seat.priceMinor, CURRENCY)}${isTaken ? ', taken' : ''}`}
      aria-pressed={state === EXAMPLE_SEAT.YOURS}
      aria-disabled={isTaken || !isChoosing}
      transform={seat.transform}
      className="land-seat"
      style={{ '--seat': seat.colour } as CSSProperties}
      onClick={onPress}
      onKeyDown={onKeyDown}
    >
      <rect x="-0.5" y="-0.6" width="1" height="1.2" fill="transparent" />
      <rect x="-0.41" y="-0.41" width="0.82" height="0.82" rx="0.2" className="land-seat-face" />
      <path d="M-0.14 -0.14L0.14 0.14M0.14 -0.14L-0.14 0.14" className="land-seat-cross" />
      <path d="M-0.19 0.01L-0.05 0.15L0.2 -0.14" className="land-seat-tick" />
    </g>
  );
};
