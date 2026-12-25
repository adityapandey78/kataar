'use client';
import { type ReactNode, useRef, useState } from 'react';
import { DATE_SCOPE } from '@kataar/shared';
import { ConfirmDialog } from '@/common/components/dialog';
import { plural } from '@/common/helpers/format';
import { Stopped } from '@/common/helpers/operation';
import type { WhichDates } from '@/modules/shows/services/shows-api';

interface Asking {
  answer(which: WhichDates): void;
  stop(): void;
}

/**
 * A change to one date of a series can be meant for all of them. `ask` finds out, then makes the change. With `coming` below two there is
 * nothing to ask. As long as the other dates have not come it is a way to count them, because a change must not go to one date unasked.
 * Whoever leaves the question has changed nothing (`Stopped`), and is back at the button they pressed.
 */
export const useWhichDates = (
  date: string,
  coming: number | (() => Promise<number>),
): {
  question: ReactNode;
  ask<Answer>(change: (which: WhichDates) => Promise<Answer>): Promise<Answer>;
} => {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [count, setCount] = useState(0);
  const pressed = useRef<Element | null>(null);

  const ask = async <Answer,>(change: (which: WhichDates) => Promise<Answer>): Promise<Answer> => {
    pressed.current = document.activeElement;
    const counted = typeof coming === 'number' ? coming : await coming();
    if (counted < 2) {
      return change(undefined);
    }
    setCount(counted);
    const answered = new Promise<WhichDates>((resolve, reject) =>
      setAsking({ answer: resolve, stop: () => reject(new Stopped()) }),
    );
    return change(await answered);
  };
  const answer = (which: WhichDates) => {
    setAsking(null);
    asking?.answer(which);
  };
  const stop = () => {
    setAsking(null);
    asking?.stop();
    // By then the button is no longer busy
    setTimeout(() => {
      if (pressed.current instanceof HTMLElement) {
        pressed.current.focus();
      }
    });
  };
  const question = (
    <ConfirmDialog
      open={asking !== null}
      title={`Change only ${date}, or all ${plural(count, 'coming date')}?`}
      body="Every date keeps its own day, its tickets and its sales."
      confirmLabel="All coming dates"
      cancelLabel="Only this date"
      onConfirm={() => answer(DATE_SCOPE.ALL_COMING)}
      onCancel={() => answer(undefined)}
      onLeave={stop}
    />
  );
  return { question, ask };
};
