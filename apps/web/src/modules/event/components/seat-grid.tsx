'use client';
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- rows are flex boxes that skip painting off screen, which table elements cannot be */

import {
  memo,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Button } from '@/common/components/button';
import { Cross, Seat } from '@/common/components/icons';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { SOUND } from '@/common/constants/sounds';
import { playSound } from '@/common/helpers/sound';
import type { SeatMapRow } from '@/common/types/event';
import { SEAT_LETTER, type SeatLetter } from '@/modules/event/constants/seats';
import { findFreeSeat, findNextSeat } from '@/modules/event/helpers/seat-keys';
import type { SeatGridProps } from '@/modules/event/types/components';

const LABEL_WIDTH = '2.75rem';

export const SeatGrid = ({ rows, section, sectionName, isAtLimit, onToggle }: SeatGridProps) => {
  const { isFree, isSelected } = section;
  const scroller = useRef<HTMLDivElement>(null);
  const [activeSeat, setActiveSeat] = useState(() => rows[0]?.firstIndex ?? 0);
  const seatsInWidestRow = Math.max(0, ...rows.map((row) => row.seats));

  useEffect(() => {
    const box = scroller.current;
    if (box) {
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    }
  }, []);

  const focusSeat = (index: number, isCentred = false) => {
    setActiveSeat(index);
    const seat = scroller.current?.querySelector<HTMLElement>(`[data-seat="${index}"]`);
    // Found by a button, it has to be marked for a finger and a mouse too, and not only for the keyboard
    seat?.focus({ preventScroll: true, focusVisible: isCentred || undefined });
    seat?.scrollIntoView(
      isCentred ? { block: 'center', inline: 'center' } : { block: 'nearest', inline: 'nearest' },
    );
  };

  const toggle = (index: number) => {
    if (!isSelected(index) && !isFree(index)) {
      return;
    }
    if (isAtLimit && !isSelected(index)) {
      return playSound(SOUND.LIMIT);
    }
    onToggle(index);
  };

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    const seat = (event.target as HTMLElement).closest<HTMLElement>('[data-seat]');
    if (!seat) {
      return;
    }
    const index = Number(seat.dataset.seat);
    setActiveSeat(index);
    toggle(index);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === KEYBOARD_KEY.ENTER || event.key === KEYBOARD_KEY.SPACE) {
      event.preventDefault();
      toggle(activeSeat);
      return;
    }
    const next = findNextSeat(rows, activeSeat, event.key);
    if (next === null) {
      return;
    }
    event.preventDefault();
    focusSeat(next);
  };

  const showFreeSeat = () => {
    const freeSeat = findFreeSeat(rows, activeSeat, section);
    if (freeSeat !== undefined) {
      focusSeat(freeSeat, true);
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
          aria-label={`Seats in ${sectionName}`}
          aria-rowcount={rows.length}
          aria-colcount={seatsInWidestRow}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          className="mx-auto min-w-full py-5"
          style={{ width: `calc(${seatsInWidestRow} * var(--pitch) + 2 * ${LABEL_WIDTH})` }}
        >
          {rows.map((row) => (
            <MemoSeatRow
              key={row.firstIndex}
              row={row}
              letters={lettersOfRow(section, row)}
              activeOffset={
                activeSeat >= row.firstIndex && activeSeat < row.firstIndex + row.seats
                  ? activeSeat - row.firstIndex
                  : null
              }
            />
          ))}
        </div>
      </div>
    </>
  );
};

/** One letter per seat, so an unchanged row compares equal and is not rendered again when a live update lands. */
const lettersOfRow = (section: SeatGridProps['section'], { firstIndex, seats }: SeatMapRow) =>
  Array.from({ length: seats }, (_, offset) => letterOf(section, firstIndex + offset)).join('');

const letterOf = (section: SeatGridProps['section'], index: number): SeatLetter => {
  if (section.isSelected(index)) {
    return SEAT_LETTER.SELECTED;
  }
  return section.isFree(index) ? SEAT_LETTER.FREE : SEAT_LETTER.TAKEN;
};

const SeatRow = ({
  row,
  letters,
  activeOffset,
}: {
  row: SeatMapRow;
  letters: string;
  activeOffset: number | null;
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
        {Array.from(letters, (letter, offset) => (
          <SeatCell
            key={offset}
            label={`Row ${row.label}, seat ${offset + 1}`}
            number={offset + 1}
            index={row.firstIndex + offset}
            letter={letter}
            isActive={offset === activeOffset}
          />
        ))}
      </span>
    </div>
  );
};

const MemoSeatRow = memo(SeatRow);

const SeatCell = ({
  label,
  number,
  index,
  letter,
  isActive,
}: {
  label: string;
  number: number;
  index: number;
  letter: string;
  isActive: boolean;
}) => {
  return (
    <span
      role="gridcell"
      className="seat"
      data-seat={index}
      data-state={letter}
      tabIndex={isActive ? 0 : -1}
      aria-label={letter === SEAT_LETTER.TAKEN ? `${label}, taken` : label}
      aria-selected={letter === SEAT_LETTER.SELECTED}
      aria-disabled={letter === SEAT_LETTER.TAKEN || undefined}
    >
      <i>{renderMark(letter, number)}</i>
    </span>
  );
};

const renderMark = (letter: string, number: ReactNode) => {
  switch (letter) {
    case SEAT_LETTER.SELECTED:
      return <Seat />;
    case SEAT_LETTER.TAKEN:
      return <Cross className="size-4" />;
    default:
      return number;
  }
};

const LEGEND = [
  { letter: SEAT_LETTER.FREE, name: 'Free' },
  { letter: SEAT_LETTER.SELECTED, name: 'Yours' },
  { letter: SEAT_LETTER.TAKEN, name: 'Taken' },
];

const Legend = () => {
  return (
    <ul className="flex gap-3 text-[0.9375rem] text-mute [--pitch:1.75rem] lg:gap-6">
      {LEGEND.map(({ letter, name }) => (
        <li key={letter} className="flex items-center gap-0.5">
          <span aria-hidden className="seat !cursor-default" data-state={letter}>
            <i>{renderMark(letter, null)}</i>
          </span>
          {name}
        </li>
      ))}
    </ul>
  );
};
