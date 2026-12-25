import type { ReactNode } from 'react';
import { EMPTY_REASON, EMPTY_SIZE, type EmptyReason } from '@/common/constants/looks';

/** Why there is nothing: nothing yet, nothing that matches, nothing left to do, or not for this person. */
type Line = EmptyReason;

const SIZES = {
  page: 'text-[clamp(3.75rem,10vw,9rem)]',
  part: 'text-[clamp(2.75rem,12vw,4rem)] lg:text-[5rem]',
};

interface Props {
  title: string;
  /** Says at a glance why it is empty. Left out with a `picture`, and in a panel beside other content. */
  line?: Line;
  /** An object of its own, for the first visit to its place. */
  picture?: ReactNode;
  as?: 'h1' | 'h2';
  /** `page` and `part` are set in display type, `row` like the title of a panel. */
  size?: keyof typeof SIZES | 'row';
  /** What puts something here, or what stands in the way. */
  children?: ReactNode;
  /** The one next step. */
  action?: ReactNode;
}

/** A place with nothing in it, and the way on from there. */
export const Empty = ({
  title,
  line,
  picture,
  as: Title = 'h2',
  size = Title === 'h1' ? EMPTY_SIZE.PAGE : EMPTY_SIZE.ROW,
  children,
  action,
}: Props) => {
  const small = size === EMPTY_SIZE.ROW;
  const words = (
    <div className="min-w-0">
      {line && <Strokes40 of={line} />}
      <Title
        className={
          small ? 'text-2xl font-bold tracking-[-0.02em]' : `display break-words ${SIZES[size]}`
        }
      >
        {title}
      </Title>
      {children && (
        <div className={`max-w-xl text-lg text-mute ${small ? 'mt-1' : 'mt-6'}`}>{children}</div>
      )}
      {action && <div className={small ? 'mt-2' : 'mt-8'}>{action}</div>}
    </div>
  );
  if (!picture) {
    return <section>{words}</section>;
  }
  return (
    <section className="grid items-center gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_25rem]">
      {words}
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

const STROKES = Array.from({ length: 40 }, (_, place) => place);
const inGap = (place: number) => place >= 15 && place < 25;

const stands = (line: Line, place: number): boolean => {
  switch (line) {
    case EMPTY_REASON.NOTHING_YET:
      return false;
    case EMPTY_REASON.NO_MATCH:
      return !inGap(place);
    case EMPTY_REASON.ALL_DONE:
    case EMPTY_REASON.NOT_ALLOWED:
      return true;
  }
};

/** The brand's line of 40. Decorative: the title says the same. */
const Strokes40 = ({ of: line }: { of: Line }) => {
  return (
    <svg aria-hidden viewBox="0 -3 237 23" className="mb-7 block w-full max-w-md overflow-visible">
      <g fill="currentColor" opacity={line === EMPTY_REASON.NOT_ALLOWED ? 0.5 : 1}>
        {STROKES.map((place) => {
          const tall = stands(line, place);
          return (
            <rect
              key={place}
              x={place * 6}
              width="3"
              y={tall ? 0 : 14}
              height={tall ? 20 : 6}
              opacity={tall ? 1 : 0.4}
            />
          );
        })}
      </g>
      {line === EMPTY_REASON.NOT_ALLOWED && (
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
      )}
    </svg>
  );
};
