import type { ReactNode, Ref } from 'react';
import { Digits } from '@/common/components/digits';
import { Notice, type Told } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatCountdown } from '@/common/helpers/format';
import { fitType } from '@/common/helpers/poster-seed';
import { secondsUntil } from '@/common/hooks/use-server-time';
import { LinePicture, type Scene } from '@/modules/event/components/line-picture';

export interface MomentProps {
  title: string;
  icon?: ReactNode;
  figure: ReactNode;
  /** What the figure counts. */
  under: ReactNode;
  scene: Scene;
  ahead?: number;
  joined?: boolean;
  soldOut?: boolean;
  /** What happens next. */
  words: string;
  /** For a screen reader, when it changes. Never something that ticks. */
  news?: string;
  /** The same, for what cannot wait. */
  call?: string;
  action?: ReactNode;
}

/**
 * The part of an event's page that waits: for the opening, or for one's turn. Always the same parts in the same places,
 * so that nothing below it moves when a new moment comes.
 */
export const Moment = ({
  seed,
  ref,
  title,
  icon,
  figure,
  under,
  scene,
  ahead,
  joined,
  soldOut,
  words,
  news = '',
  call = '',
  action,
  error,
}: MomentProps & { seed: string; error: Told | null; ref?: Ref<HTMLHeadingElement> }) => {
  return (
    <section aria-labelledby="moment" className="mt-9 lg:mt-14">
      <h2
        ref={ref}
        id="moment"
        tabIndex={-1}
        className="figures flex items-center gap-3 text-xl leading-tight font-bold tracking-[-0.01em] outline-none lg:text-2xl"
      >
        {icon}
        {title}
      </h2>
      <div className="@container">
        <div className="mt-3 flex h-[21cqw] items-end">{figure}</div>
      </div>
      <div className="figures mt-3 flex min-h-7 flex-wrap justify-between gap-x-8 text-lg font-bold lg:mt-5 lg:text-2xl">
        {under}
      </div>
      <LinePicture seed={seed} scene={scene} ahead={ahead} joined={joined} soldOut={soldOut} />
      <p className="mt-3 min-h-[4.35em] max-w-[38rem] leading-snug text-mute lg:text-lg">{words}</p>
      {error && (
        <div className="mt-4">
          <Notice tone={NOTICE_TONE.FAILED} {...error} />
        </div>
      )}
      {action && <div className="z-20 mt-4 max-lg:sticky max-lg:bottom-4">{action}</div>}
      <output className="sr-only">{news}</output>
      <p aria-live="assertive" className="sr-only">
        {call}
      </p>
    </section>
  );
};

/** Part of the width that a character of the display face takes, at a size of 1. As `Digits` sets them. */
const widthOf = (text: string) =>
  Array.from(text).reduce((sum, character) => sum + (/\d/.test(character) ? 0.53 : 0.29), 0);
const LARGEST = 24;

/** `widest` is the longest it can get while it counts, so that its size stays the same all the way down. */
export const BigDigits = ({
  children,
  widest = children,
  timer = false,
  urgent = false,
}: {
  children: string;
  widest?: string;
  timer?: boolean;
  urgent?: boolean;
}) => {
  return (
    <p
      role={timer ? 'timer' : undefined}
      className={`display !leading-[0.86] ${urgent ? 'text-rani' : ''}`}
      style={{ fontSize: `${Math.min(LARGEST, 98 / widthOf(widest))}cqw` }}
    >
      <Digits>{children}</Digits>
    </p>
  );
};

export const BigWords = ({ children }: { children: string }) => {
  return (
    <p
      className="display !leading-[0.9]"
      style={{
        fontSize: `${fitType(children, { width: 100, height: 21, max: LARGEST, glyph: 0.56, leading: 0.9 })}cqw`,
      }}
    >
      {children}
    </p>
  );
};

const HOUR = 3_600;
const DAY = 24 * HOUR;

/** Days while there are two or more, then a clock. */
export const Countdown = ({ to, now }: { to: string; now: number }) => {
  const left = secondsUntil(to, now);
  if (left >= 2 * DAY) {
    return <BigWords>{`${Math.floor(left / DAY)} days`}</BigWords>;
  }
  const hours = Math.floor(left / HOUR);
  return (
    <BigDigits timer>
      {hours > 0
        ? `${hours}:${formatCountdown(left % HOUR).padStart(5, '0')}`
        : formatCountdown(left)}
    </BigDigits>
  );
};
