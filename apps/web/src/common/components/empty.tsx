import { EMPTY_REASON, EMPTY_SIZE, type EmptyReason } from '@/common/constants/looks';
import type { EmptyProps } from '@/common/types/components';

const TITLE_SIZES = {
  page: 'text-[clamp(3.75rem,10vw,9rem)]',
  part: 'text-[clamp(2.75rem,12vw,4rem)] lg:text-[5rem]',
};

export const Empty = ({
  title,
  reason,
  picture,
  as: Title = 'h2',
  size = Title === 'h1' ? EMPTY_SIZE.PAGE : EMPTY_SIZE.ROW,
  children,
  action,
}: EmptyProps) => {
  const isSmall = size === EMPTY_SIZE.ROW;
  const content = (
    <div className="min-w-0">
      {reason && <QueueDrawing reason={reason} />}
      <Title
        className={
          isSmall
            ? 'text-2xl font-bold tracking-[-0.02em]'
            : `display break-words ${TITLE_SIZES[size]}`
        }
      >
        {title}
      </Title>
      {children && (
        <div className={`max-w-xl text-lg text-mute ${isSmall ? 'mt-1' : 'mt-6'}`}>{children}</div>
      )}
      {action && <div className={isSmall ? 'mt-2' : 'mt-8'}>{action}</div>}
    </div>
  );
  if (!picture) {
    return <section>{content}</section>;
  }
  return (
    <section className="grid items-center gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_25rem]">
      {content}
      <div
        aria-hidden
        inert
        className="still mx-auto w-full max-w-[19rem] -rotate-3 lg:max-w-none lg:rotate-2"
      >
        {picture}
      </div>
    </section>
  );
};

const STROKE_COUNT = 40;
const isInGap = (place: number) => place >= 15 && place < 25;

const isTall = (reason: EmptyReason, place: number): boolean => {
  switch (reason) {
    case EMPTY_REASON.NOTHING_YET:
      return false;
    case EMPTY_REASON.NO_MATCH:
      return !isInGap(place);
    case EMPTY_REASON.ALL_DONE:
    case EMPTY_REASON.NOT_ALLOWED:
      return true;
  }
};

/** Decorative: the title says the same. */
const QueueDrawing = ({ reason }: { reason: EmptyReason }) => {
  const isRopedOff = reason === EMPTY_REASON.NOT_ALLOWED;
  return (
    <svg aria-hidden viewBox="0 -3 237 23" className="mb-7 block w-full max-w-md overflow-visible">
      <g fill="currentColor" opacity={isRopedOff ? 0.5 : 1}>
        {Array.from({ length: STROKE_COUNT }, (_, place) => (
          <Stroke key={place} place={place} tall={isTall(reason, place)} />
        ))}
      </g>
      {isRopedOff && <RopeDrawing />}
    </svg>
  );
};

const Stroke = ({ place, tall }: { place: number; tall: boolean }) => (
  <rect x={place * 6} width="3" y={tall ? 0 : 14} height={tall ? 20 : 6} opacity={tall ? 1 : 0.4} />
);

const RopeDrawing = () => (
  <g>
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      d="M1.5 5Q60 19 118.5 5Q177 19 235.5 5"
    />
    {[0, 117, 234].map((x) => (
      <rect key={x} x={x} y="-3" width="3" height="23" fill="currentColor" />
    ))}
  </g>
);
