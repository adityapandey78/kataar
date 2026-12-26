import type { Ref } from 'react';
import { DAY_MS, HOUR_MS } from '@kataar/shared';
import { Digits } from '@/common/components/digits';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatCountdown } from '@/common/helpers/format';
import { fitType } from '@/common/helpers/poster-seed';
import { secondsUntil } from '@/common/hooks/use-server-time';
import type { NoticeContent } from '@/common/types/components';
import { QueuePicture } from '@/modules/event/components/queue-picture';
import type { WaitingMoment } from '@/modules/event/types/components';

/** Always the same parts in the same places, so that nothing below it moves when a new moment comes. */
export const WaitingStage = ({
  seed,
  ref,
  title,
  icon,
  figure,
  caption,
  scene,
  ahead,
  hasJoined,
  isSoldOut,
  explanation,
  politeAnnouncement = '',
  urgentAnnouncement = '',
  action,
  error,
}: WaitingMoment & {
  seed: string;
  error: NoticeContent | null;
  ref?: Ref<HTMLHeadingElement>;
}) => {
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
        {caption}
      </div>
      <QueuePicture
        seed={seed}
        scene={scene}
        ahead={ahead}
        hasJoined={hasJoined}
        isSoldOut={isSoldOut}
      />
      <p className="mt-3 min-h-[4.35em] max-w-[38rem] leading-snug text-mute lg:text-lg">
        {explanation}
      </p>
      {error && (
        <div className="mt-4">
          <Notice tone={NOTICE_TONE.FAILED} {...error} />
        </div>
      )}
      {action && <div className="z-20 mt-4 max-lg:sticky max-lg:bottom-4">{action}</div>}
      <output className="sr-only">{politeAnnouncement}</output>
      <p aria-live="assertive" className="sr-only">
        {urgentAnnouncement}
      </p>
    </section>
  );
};

/** How wide a text in the display face is at a size of 1, with the figures as `Digits` sets them. */
const widthOf = (text: string) =>
  Array.from(text).reduce((sum, character) => sum + (/\d/.test(character) ? 0.53 : 0.29), 0);
const MAX_FONT_SIZE = 24;

/** `widest` is the longest it can get while it counts, so that its size stays the same all the way down. */
export const BigDigits = ({
  children,
  widest = children,
  isTimer = false,
  isUrgent = false,
}: {
  children: string;
  widest?: string;
  isTimer?: boolean;
  isUrgent?: boolean;
}) => {
  return (
    <p
      role={isTimer ? 'timer' : undefined}
      className={`display !leading-[0.86] ${isUrgent ? 'text-rani' : ''}`}
      style={{ fontSize: `${Math.min(MAX_FONT_SIZE, 98 / widthOf(widest))}cqw` }}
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
        fontSize: `${fitType(children, { width: 100, height: 21, max: MAX_FONT_SIZE, glyph: 0.56, leading: 0.9 })}cqw`,
      }}
    >
      {children}
    </p>
  );
};

const HOUR_SECONDS = HOUR_MS / 1000;
const DAY_SECONDS = DAY_MS / 1000;

export const Countdown = ({ to, now }: { to: string; now: number }) => {
  const secondsLeft = secondsUntil(to, now);
  if (secondsLeft >= 2 * DAY_SECONDS) {
    return <BigWords>{`${Math.floor(secondsLeft / DAY_SECONDS)} days`}</BigWords>;
  }
  const hours = Math.floor(secondsLeft / HOUR_SECONDS);
  return (
    <BigDigits isTimer>
      {hours > 0
        ? `${hours}:${formatCountdown(secondsLeft % HOUR_SECONDS).padStart(5, '0')}`
        : formatCountdown(secondsLeft)}
    </BigDigits>
  );
};
