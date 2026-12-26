'use client';
import { type RefObject, useEffect, useEffectEvent, useRef } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { BUTTON_SIZE, BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { isFocusLost } from '@/common/helpers/focus';
import { formatCount } from '@/common/helpers/format';
import type { LongListProps } from '@/common/types/components';

/** After that there is a button, so that the foot of the page can be reached. */
const AUTO_LOADED_PAGES = 2;
const LOAD_AHEAD_MARGIN = '0px 0px 600px';

/** The next page comes by itself twice, then somebody asks for it. */
export const LongList = ({ list: { pages, next }, shown, what, children }: LongListProps) => {
  const pageCount = pages.length;
  const { exists, busy, error, load } = next;
  const endRef = useRef<HTMLDivElement>(null);
  const { rowsRef, buttonRef, rememberRows } = useFocusFirstNewRow(pageCount);

  const showMore = () => {
    rememberRows();
    if (!busy) {
      load();
    }
  };
  // After an error it is up to the person: what does not work would be asked for again and again
  const loadsByItself = exists && !busy && !error && pageCount <= AUTO_LOADED_PAGES;
  useWhenNear(endRef, loadsByItself, () =>
    document.activeElement === buttonRef.current ? showMore() : load(),
  );

  return (
    <>
      <div ref={rowsRef} className="contents">
        {children}
      </div>
      <output className="sr-only">{pageCount > 1 && `${formatCount(shown)} ${what} shown`}</output>
      {exists && (
        <div ref={endRef} className="mt-7 grid justify-items-start gap-4">
          {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
          {/* Not switched off while it loads: that would take the keyboard away from it */}
          <Button
            ref={buttonRef}
            tone={BUTTON_TONE.QUIET}
            size={BUTTON_SIZE.SMALL}
            aria-disabled={busy}
            onClick={showMore}
          >
            {busy && <span aria-hidden className="spinner" />}
            Show more
          </Button>
        </div>
      )}
    </>
  );
};

const findRows = (list: HTMLElement | null) => [...(list?.querySelectorAll('li') ?? [])];

/** After a press on the button, the keyboard goes on at the first row that was not there before. */
const useFocusFirstNewRow = (pageCount: number) => {
  const rowsRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rowsBeforeRef = useRef<ReadonlySet<Element> | null>(null);

  useEffect(() => {
    const rowsBefore = rowsBeforeRef.current;
    rowsBeforeRef.current = null;
    // They may have gone on elsewhere meanwhile. A button that is gone leaves the keyboard with nobody
    const isStillHere = isFocusLost() || document.activeElement === buttonRef.current;
    if (!rowsBefore || !isStillHere) {
      return;
    }
    const firstNewRow = findRows(rowsRef.current).find((row) => !rowsBefore.has(row));
    if (firstNewRow) {
      firstNewRow.tabIndex = -1;
      firstNewRow.focus();
    }
  }, [pageCount]);

  const rememberRows = () => {
    rowsBeforeRef.current = new Set(findRows(rowsRef.current));
  };
  return { rowsRef, buttonRef, rememberRows };
};

const useWhenNear = (
  elementRef: RefObject<HTMLElement | null>,
  isWatching: boolean,
  callback: () => void,
) => {
  const onNear = useEffectEvent(callback);
  useEffect(() => {
    if (!isWatching || !elementRef.current) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && onNear(), {
      rootMargin: LOAD_AHEAD_MARGIN,
    });
    observer.observe(elementRef.current);
    return () => observer.disconnect();
  }, [isWatching, elementRef]);
};
