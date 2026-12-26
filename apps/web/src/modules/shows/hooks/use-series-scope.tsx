'use client';
import { type ReactNode, useRef, useState } from 'react';
import { DATE_SCOPE } from '@kataar/shared';
import { ConfirmDialog } from '@/common/components/dialog';
import { ActionCancelledError } from '@/common/helpers/announce-result';
import { plural } from '@/common/helpers/format';
import type { ScopeQuestion } from '@/modules/shows/types/hooks';
import type { WhichDates } from '@/modules/shows/types/services';

/**
 * A change to one date of a series can be meant for all of them. `ask` finds out, then makes the change. With fewer than two upcoming
 * dates there is nothing to ask. As long as the other dates have not come, `upcomingDates` is a way to count them, because a change must
 * not go to one date unasked. Whoever leaves the question has changed nothing (`ActionCancelledError`), and is back at the button they pressed.
 */
export const useSeriesScope = (
  dateText: string,
  upcomingDates: number | (() => Promise<number>),
): {
  question: ReactNode;
  ask<Answer>(change: (scope: WhichDates) => Promise<Answer>): Promise<Answer>;
} => {
  const [openQuestion, setOpenQuestion] = useState<ScopeQuestion | null>(null);
  const [dateCount, setDateCount] = useState(0);
  const pressedButton = useRef<Element | null>(null);

  const ask = async <Answer,>(change: (scope: WhichDates) => Promise<Answer>): Promise<Answer> => {
    pressedButton.current = document.activeElement;
    const count = typeof upcomingDates === 'number' ? upcomingDates : await upcomingDates();
    if (count < 2) {
      return change(undefined);
    }
    setDateCount(count);
    const answered = new Promise<WhichDates>((resolve, reject) =>
      setOpenQuestion({ answer: resolve, cancel: () => reject(new ActionCancelledError()) }),
    );
    return change(await answered);
  };
  const answer = (scope: WhichDates) => {
    setOpenQuestion(null);
    openQuestion?.answer(scope);
  };
  const cancel = () => {
    setOpenQuestion(null);
    openQuestion?.cancel();
    // By then the button is no longer busy
    setTimeout(() => {
      if (pressedButton.current instanceof HTMLElement) {
        pressedButton.current.focus();
      }
    });
  };
  const question = (
    <ConfirmDialog
      open={openQuestion !== null}
      title={`Change only ${dateText}, or all ${plural(dateCount, 'coming date')}?`}
      body="Every date keeps its own day, its tickets and its sales."
      confirmLabel="All coming dates"
      cancelLabel="Only this date"
      onConfirm={() => answer(DATE_SCOPE.ALL_COMING)}
      onCancel={() => answer(undefined)}
      onLeave={cancel}
    />
  );
  return { question, ask };
};
