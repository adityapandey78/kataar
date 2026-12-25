'use client';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- rows are flex boxes that skip painting off screen, which table elements cannot be */

import { SEAT_LETTER, type SeatLetter } from '@/modules/event/constants/seats';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { SOUND } from '@/common/constants/sounds';
import {
  memo,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Button } from '@/common/components/button';
import { Cross, Seat } from '@/common/components/icons';
import { play } from '@/common/helpers/sound';
import type { SeatMapRow } from '@/common/types/event';
import { move } from '@/modules/event/helpers/seat-keys';
import type { OpenSection } from '@/modules/event/types';

const LABEL_WIDTH = '2.75rem';

interface Props {
  rows: SeatMapRow[];
  section: Pick<OpenSection, 'isFree' | 'isSelected'>;
  name: string;
  /** The buyer is at the ticket limit: only selected seats respond. */
  full: boolean;
  onToggle(index: number): void;
}

export const SeatGrid = ({ rows, section, name, full, onToggle }: Props) => {
  const { isFree, isSelected } = section;
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => rows[0]?.firstIndex ?? 0);
  const widest = Math.max(0, ...rows.map((row) => row.seats));

  useEffect(() => {
    const box = scroller.current;
    if (box) {
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    }
  }, []);

  const focusSeat = (index: number, centre = false) => {
    setActive(index);
    const seat = scroller.current?.querySelector<HTMLElement>(`[data-seat="${index}"]`);
    // Found by a button, it has to be marked for a finger and a mouse too, and not only for the keyboard
    seat?.focus({ preventScroll: true, focusVisible: centre || undefined });
    seat?.scrollIntoView(
      centre ? { block: 'center', inline: 'center' } : { block: 'nearest', inline: 'nearest' },
    );
  };

  const toggle = (index: number) => {
    if (isSelected(index) || (isFree(index) && !full)) {
      return onToggle(index);
    }
    if (isFree(index)) {
      play(SOUND.LIMIT);
    }
  };

  const onClick = (event: MouseEvent<HTMLElement>) => {
    const seat = (event.target as HTMLElement).closest<HTMLElement>('[data-seat]');
    if (!seat) {
      return;
    }
    const index = Number(seat.dataset.seat);
    setActive(index);
    toggle(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === KEYBOARD_KEY.ENTER || event.key === KEYBOARD_KEY.SPACE) {
      event.preventDefault();
      toggle(active);
      return;
    }
    const next = move(rows, active, event.key);
    if (next === null) {
      return;
    }
    event.preventDefault();
    focusSeat(next);
  };

  const showFreeSeat = () => {
    const seats = rows.flatMap((row) =>
      Array.from({ length: row.seats }, (_, offset) => row.firstIndex + offset),
    );
    const open = seats.filter((index) => isFree(index) && !isSelected(index));
    const next = open.find((index) => index > active) ?? open[0];
    if (next !== undefined) {
      focusSeat(next, true);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 pb-4 lg:px-10">
        <Legend />
        <Button size={BUTTON_SIZE.SMALL} onClick={showFreeSeat}>
          <Seat />
          Find a free seat
        </Button>
      </div>
      <div
        ref={scroller}
        className="min-h-0 grow overflow-auto overscroll-contain bg-[#0d0b0f] [--pitch:2.75rem] pointer-fine:[--pitch:2.375rem]"
      >
        <div
          role="grid"
          tabIndex={-1}
          aria-label={`Seats in ${name}`}
          aria-rowcount={rows.length}
          aria-colcount={widest}
          onClick={onClick}
          onKeyDown={onKeyDown}
          className="mx-auto min-w-full py-5"
          style={{ width: `calc(${widest} * var(--pitch) + 2 * ${LABEL_WIDTH})` }}
        >
          {rows.map((row) => (
            <Row
              key={row.firstIndex}
              row={row}
              states={Array.from({ length: row.seats }, (_, offset) =>
                stateOf(section, row.firstIndex + offset),
              ).join('')}
              activeOffset={
                active >= row.firstIndex && active < row.firstIndex + row.seats
                  ? active - row.firstIndex
                  : -1
              }
            />
          ))}
        </div>
      </div>
    </>
  );
};

/** One letter per seat, so an unchanged row compares equal and is not rendered again when a live update lands. */
const stateOf = (section: Props['section'], index: number): SeatLetter => {
  if (section.isSelected(index)) {
    return SEAT_LETTER.SELECTED;
  }
  return section.isFree(index) ? SEAT_LETTER.FREE : SEAT_LETTER.TAKEN;
};

const SeatRow = ({
  row,
  states,
  activeOffset,
}: {
  row: SeatMapRow;
  states: string;
  activeOffset: number;
}) => {
  return (
    <div role="row" className="seat-row">
      <span
        role="rowheader"
        className="sticky left-0 z-10 grid shrink-0 place-items-center bg-[#0d0b0f] text-[0.9375rem] font-bold text-ink"
        style={{ width: LABEL_WIDTH }}
      >
        <span className="sr-only">Row </span>
        {row.label}
      </span>
      <span
        role="presentation"
        className="flex grow justify-center"
        style={{ paddingRight: LABEL_WIDTH }}
      >
        {Array.from(states, (state, offset) => (
          <Place
            key={offset}
            label={`Row ${row.label}, seat ${offset + 1}`}
            number={offset + 1}
            index={row.firstIndex + offset}
            state={state}
            active={offset === activeOffset}
          />
        ))}
      </span>
    </div>
  );
};

const Row = memo(SeatRow);

const Place = ({
  label,
  number,
  index,
  state,
  active,
}: {
  label: string;
  number: number;
  index: number;
  state: string;
  active: boolean;
}) => {
  return (
    <span
      role="gridcell"
      className="seat"
      data-seat={index}
      data-state={state}
      tabIndex={active ? 0 : -1}
      aria-label={state === 't' ? `${label}, taken` : label}
      aria-selected={state === 's'}
      aria-disabled={state === 't' || undefined}
    >
      <i>{markOf(state, number)}</i>
    </span>
  );
};

/** Yours, taken, or free with its number. */
const markOf = (state: string, number: ReactNode) => {
  switch (state) {
    case 's':
      return <Seat />;
    case 't':
      return <Cross className="size-4" />;
    default:
      return number;
  }
};

const Legend = () => {
  return (
    <ul className="flex gap-3 text-[0.9375rem] text-mute [--pitch:1.75rem] lg:gap-6">
      {(
        [
          ['f', 'Free'],
          ['s', 'Yours'],
          ['t', 'Taken'],
        ] as const
      ).map(([state, name]) => (
        <li key={state} className="flex items-center gap-0.5">
          <span aria-hidden className="seat !cursor-default" data-state={state}>
            <i>{markOf(state, null)}</i>
          </span>
          {name}
        </li>
      ))}
    </ul>
  );
};
