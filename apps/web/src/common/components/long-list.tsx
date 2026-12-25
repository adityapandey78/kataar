'use client';
import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { BUTTON_SIZE, BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { formatCount } from '@/common/helpers/format';
import type { NextPage } from '@/common/hooks/use-list';

/** Pages that come by themselves after the first. Then there is a button, so that the foot of the page can be reached. */
const BY_THEMSELVES = 2;
/** The next page is asked for this long before its place is on screen. */
const AHEAD = '0px 0px 600px';

interface Props {
  /** Of `useList`. */
  list: { pages: unknown[]; next: NextPage };
  /** How many there are and what they are called, read out when more have come: "60 orders shown". */
  shown: number;
  what: string;
  /** The rows. Each of them is an `li`. */
  children: ReactNode;
}

/** A list that goes on. The one rule for all of them: the next page comes by itself twice, then somebody asks for it. */
export const LongList = ({ list: { pages, next }, shown, what, children }: Props) => {
  const rows = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  /** What was there when the button was pressed. The keyboard goes on after it. */
  const known = useRef<ReadonlySet<Element> | null>(null);
  const opened = pages.length;
  const { exists, busy, error, load } = next;

  const press = () => {
    known.current = new Set(rows.current?.querySelectorAll('li'));
    if (!busy) {
      load();
    }
  };
  useEffect(() => {
    const before = known.current;
    known.current = null;
    const { activeElement } = document;
    // They may have gone on elsewhere meanwhile. A button that is gone leaves the keyboard with nobody
    if (!before || (activeElement !== document.body && activeElement !== button.current)) {
      return;
    }
    const first = [...(rows.current?.querySelectorAll('li') ?? [])].find((row) => !before.has(row));
    if (!first) {
      return;
    }
    first.tabIndex = -1;
    first.focus();
  }, [opened]);

  // After an error it is up to the person: what does not work would be asked for again and again
  const byItself = exists && !busy && !error && opened <= BY_THEMSELVES;
  const comesNear = useEffectEvent(() =>
    document.activeElement === button.current ? press() : load(),
  );
  useEffect(() => {
    if (!byItself || !end.current) {
      return;
    }
    const watch = new IntersectionObserver(([place]) => place?.isIntersecting && comesNear(), {
      rootMargin: AHEAD,
    });
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [byItself]);

  return (
    <>
      <div ref={rows} className="contents">
        {children}
      </div>
      <output className="sr-only">{opened > 1 && `${formatCount(shown)} ${what} shown`}</output>
      {exists && (
        <div ref={end} className="mt-7 grid justify-items-start gap-4">
          {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
          {/* Not switched off while it loads: that would take the keyboard away from it */}
          <Button
            ref={button}
            tone={BUTTON_TONE.QUIET}
            size={BUTTON_SIZE.SMALL}
            aria-disabled={busy}
            onClick={press}
          >
            {busy && <span aria-hidden className="spinner" />}
            Show more
          </Button>
        </div>
      )}
    </>
  );
};
