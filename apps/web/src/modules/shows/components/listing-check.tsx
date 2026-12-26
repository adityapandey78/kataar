'use client';
import { type ReactNode, useId, useRef } from 'react';
import { LISTING_POINT, type ListingPoint } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { BlankShowCard, ShowCard } from '@/common/components/show-card';
import { ActionLink, TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { isFocusLost } from '@/common/helpers/focus';
import { useAction } from '@/common/hooks/use-action';
import type { ListedEvent } from '@/common/types/event';
import { EndTimePoint } from '@/modules/shows/components/end-time-point';
import {
  donePointsText,
  donePointText,
  listingPointName,
  missingPointText,
  splitListingPoints,
} from '@/modules/shows/helpers/listing-check';
import type {
  AllAgesButtonProps,
  FixTarget,
  ListingCheckProps,
  MissingPointsProps,
} from '@/modules/shows/types/components';

const FIX_LABELS: Readonly<Record<Exclude<ListingPoint, typeof LISTING_POINT.END>, string>> = {
  type: 'Say what it is',
  poster: 'Add a poster',
  about: 'Write about it',
  address: 'Add the address',
  age: 'Say from which age',
  language: 'Choose the language',
  level: 'Say how hard it is',
  weather: 'Say what happens then',
};

/** Nothing here stops anybody from selling. */
export const ListingCheck = ({ card, now, as: Title = 'h2', ...points }: ListingCheckProps) => {
  const { listing } = points;
  const id = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const { done, missing } = splitListingPoints(listing);
  const total = done.length + missing.length;
  /** What was asked for goes away with its answer, and the keyboard with it. */
  const keepFocus = () => {
    if (isFocusLost() || listRef.current?.contains(document.activeElement)) {
      titleRef.current?.focus();
    }
  };
  return (
    <section
      aria-labelledby={id}
      className="grid min-w-0 items-start gap-x-12 gap-y-9 xl:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div className="min-w-0">
        <PointStrokes done={done.length} total={total} />
        <Title
          id={id}
          ref={titleRef}
          tabIndex={-1}
          className="mt-4 text-2xl font-bold tracking-[-0.02em] outline-none"
        >
          {donePointsText(done.length, total)}
        </Title>
        <p className="mb-5 text-mute">
          {missing.length > 0
            ? 'Nothing here stops you from selling. Each point brings more people.'
            : 'Nothing left that we could ask for.'}
        </p>
        {missing.length > 0 && (
          <MissingPoints {...points} ref={listRef} missing={missing} onAnswered={keepFocus} />
        )}
        {done.length > 0 && <DonePoints done={done} listing={listing} />}
      </div>
      <CardPreview card={card} now={now} />
    </section>
  );
};

const PointStrokes = ({ done, total }: { done: number; total: number }) => (
  <svg
    aria-hidden
    viewBox={`0 0 ${total * 20 - 15} 20`}
    preserveAspectRatio="none"
    className="house-line h-10"
    style={{ width: `${total}rem` }}
  >
    {Array.from({ length: total }, (_, index) => (
      <rect
        key={index}
        x={index * 20}
        width="5"
        height="20"
        data-state={index < done ? 'sold' : 'free'}
      />
    ))}
  </svg>
);

const MissingPoints = ({
  ref,
  missing,
  listing,
  hourCycle,
  getFixTarget,
  isFinal = false,
  onEnd,
  onAllAges,
  messages,
  onAnswered,
}: MissingPointsProps) => (
  <ul ref={ref} className="divide-y divide-line border-y border-line">
    {missing.map((point) => (
      <li key={point} className="py-4">
        <p className="text-[1.0625rem] font-bold">{listingPointName(point)}</p>
        <p className="max-w-xl text-mute">{missingPointText(point, listing)}</p>
        {point === LISTING_POINT.END ? (
          <EndTimePoint
            listing={listing}
            hourCycle={hourCycle}
            messages={messages?.end}
            isFinal={isFinal}
            onEnd={onEnd}
            onAnswered={onAnswered}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-7">
            <FixLink {...getFixTarget(point)}>{FIX_LABELS[point]}</FixLink>
            {point === LISTING_POINT.AGE && (
              <AllAgesButton
                messages={messages?.allAges}
                onPress={onAllAges}
                onAnswered={onAnswered}
              />
            )}
          </div>
        )}
      </li>
    ))}
  </ul>
);

const FixLink = ({ children, ...target }: FixTarget & { children: ReactNode }) => {
  if ('press' in target) {
    return <TextButton onClick={target.press}>{children}</TextButton>;
  }
  return (
    <ActionLink href={target.href} {...(target.newTab && { target: '_blank', rel: 'noreferrer' })}>
      {children}
      {target.newTab && <span className="sr-only"> (new tab)</span>}
    </ActionLink>
  );
};

const AllAgesButton = ({ messages, onPress, onAnswered }: AllAgesButtonProps) => {
  const { busy, error, run } = useAction();
  const save = async () => {
    if (await run(onPress, messages)) {
      onAnswered();
    }
  };
  return (
    <>
      <TextButton busy={busy} onClick={save}>
        All ages may come
      </TextButton>
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </>
  );
};

const DonePoints = ({
  done,
  listing,
}: { done: ListingPoint[] } & Pick<ListingCheckProps, 'listing'>) => (
  <details className="fold mt-3">
    <summary className="flex min-h-11 cursor-pointer items-center gap-3">
      What is done
      <span className="fold-mark font-bold underline underline-offset-4" />
    </summary>
    <dl className="grid gap-3 pt-2 pb-3">
      {done.map((point) => (
        <div key={point}>
          <dt className="text-mute">{listingPointName(point)}</dt>
          <dd className="font-semibold break-words">{donePointText(point, listing)}</dd>
        </div>
      ))}
    </dl>
  </details>
);

/** Nothing in it can be pressed, and whoever hears the page has heard all of it already. */
const CardPreview = ({ card, now }: { card: ListedEvent; now: string }) => (
  <div inert className="min-w-0 max-xl:max-w-72">
    <p className="mb-3 font-semibold">How buyers see it</p>
    <div className="flex justify-center gap-4 overflow-hidden rounded-[2rem] border border-line py-7">
      <div className="w-40 shrink-0">
        <BlankShowCard title="7em" venue="11ch" />
      </div>
      <div className="w-40 shrink-0">
        <ShowCard slug="" event={card} now={now} />
      </div>
      <div className="w-40 shrink-0">
        <BlankShowCard title="5em" venue="9ch" />
      </div>
    </div>
  </div>
);
