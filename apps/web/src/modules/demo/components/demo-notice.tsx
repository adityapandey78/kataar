'use client';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Cross } from '@/common/components/icons';
import { Welcome } from '@/modules/demo/components/welcome';
import { SEEN_COOKIE, SEEN_SECONDS, STRIP_CLOSED_COOKIE } from '@/modules/demo/constants/demo';
import type { NoticeProps } from '@/modules/demo/types/demo';
import '@/modules/demo/demo.css';

/** Says that nothing here is real: once in full for each side, and then in a strip until somebody closes it. */
export const DemoNotice = ({ side, seen, isStripClosed }: NoticeProps) => {
  // The page with the two doors lets everybody choose first
  const isAtTheDoors = usePathname() === '/';
  const [isNew, setIsNew] = useState(!seen.includes(side));
  const [isAsked, setIsAsked] = useState(false);
  const [hasStrip, setHasStrip] = useState(!isStripClosed);
  const closeWelcome = () => {
    setIsNew(false);
    setIsAsked(false);
    const sides = [...new Set([...seen, side])].join('.');
    document.cookie = `${SEEN_COOKIE}=${sides}; path=/; max-age=${SEEN_SECONDS}; samesite=lax`;
  };
  const closeStrip = () => {
    setHasStrip(false);
    document.cookie = `${STRIP_CLOSED_COOKIE}=1; path=/; samesite=lax`;
  };
  return (
    <>
      {hasStrip && <Strip onAbout={() => setIsAsked(true)} onClose={closeStrip} />}
      <Welcome side={side} open={isAsked || (isNew && !isAtTheDoors)} onClose={closeWelcome} />
    </>
  );
};

const Strip = ({ onAbout, onClose }: { onAbout(): void; onClose(): void }) => (
  <aside aria-label="Demo" className="relative z-30 bg-lifted text-[0.9375rem] leading-tight">
    <div className="mx-auto flex min-h-11 max-w-[84rem] items-center gap-3 px-5 lg:px-10">
      <p className="grow">
        <strong className="text-alert">Demo</strong>: made-up events, no real money.
      </p>
      <button
        type="button"
        className="min-h-11 shrink-0 font-bold underline underline-offset-3"
        onClick={onAbout}
      >
        About
      </button>
      <button
        type="button"
        aria-label="Hide this strip"
        className="-mr-3 grid size-11 shrink-0 place-items-center text-mute hover:text-ink"
        onClick={onClose}
      >
        <Cross className="size-4" />
      </button>
    </div>
  </aside>
);
