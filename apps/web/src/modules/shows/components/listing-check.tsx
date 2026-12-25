'use client';
import { type ReactNode, useId, useRef, useState } from 'react';
import { type HourCycle, LISTING_POINT, type ListingPoint } from '@kataar/shared';
import { TimePicker } from '@/common/components/controls';
import { Notice } from '@/common/components/notice';
import { BlankShowCard, ShowCard } from '@/common/components/show-card';
import { ActionLink, TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatDayTime } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import { useAction } from '@/common/hooks/use-action';
import type { ListedEvent } from '@/common/types/event';
import { SaveOrCancel } from '@/modules/shows/components/in-place';
import { endTimeOf } from '@/modules/shows/helpers/form-times';
import {
  checkOf,
  doneWords,
  endAt,
  endProblem,
  type Listing,
  missingWords,
  pointName,
  totalWords,
} from '@/modules/shows/helpers/listing-check';
import { isKeyboardLost, useInPlace } from '@/modules/shows/hooks/use-in-place';

/** Where a point is put right: on another page, or by opening its form on this one. */
export type Way = { href: string; newTab?: boolean } | { press(): void };

interface Props {
  listing: Listing;
  /** As buyers will see it. */
  card: ListedEvent;
  now: string;
  hourCycle: HourCycle;
  /** One below the heading it stands under. */
  as?: 'h2' | 'h3';
  wayTo(point: Exclude<ListingPoint, typeof LISTING_POINT.END>): Way;
  /** Buyers read it already, so an end is said once and then stays. */
  isFinal?: boolean;
  /** By the clock at the venue, or null when our guess is right. */
  onEnd(time: string | null): Promise<unknown>;
  onAllAges(): Promise<unknown>;
  /** Left out where nothing is saved yet. */
  says?: { end: Says; allAges: Says };
}

const BUTTONS: Readonly<Record<Exclude<ListingPoint, typeof LISTING_POINT.END>, string>> = {
  type: 'Say what it is',
  poster: 'Add a poster',
  about: 'Write about it',
  address: 'Add the address',
  age: 'Say from which age',
  language: 'Choose the language',
  level: 'Say how hard it is',
  weather: 'Say what happens then',
};

/** What a listing still misses. No gate, and no colour: nothing here stops anybody from selling. */
export const ListingCheck = ({
  listing,
  card,
  now,
  hourCycle,
  as: Title = 'h2',
  wayTo,
  isFinal = false,
  onEnd,
  onAllAges,
  says,
}: Props) => {
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const { done, missing } = checkOf(listing);
  const total = done.length + missing.length;
  /** What was asked for goes away with its answer, and the keyboard with it. */
  const goOn = () => {
    if (isKeyboardLost() || list.current?.contains(document.activeElement)) {
      title.current?.focus();
    }
  };
  return (
    <section
      aria-labelledby={id}
      className="grid min-w-0 items-start gap-x-12 gap-y-9 xl:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div className="min-w-0">
        <svg
          aria-hidden
          viewBox={`0 0 ${total * 20 - 15} 20`}
          preserveAspectRatio="none"
          className="house-line h-10"
          style={{ width: `${total}rem` }}
        >
          {Array.from({ length: total }, (_, place) => (
            <rect
              key={place}
              x={place * 20}
              width="5"
              height="20"
              data-state={place < done.length ? 'sold' : 'free'}
            />
          ))}
        </svg>
        <Title
          id={id}
          ref={title}
          tabIndex={-1}
          className="mt-4 text-2xl font-bold tracking-[-0.02em] outline-none"
        >
          {totalWords(done.length, total)}
        </Title>
        <p className="mb-5 text-mute">
          {missing.length > 0
            ? 'Nothing here stops you from selling. Each point brings more people.'
            : 'Nothing left that we could ask for.'}
        </p>
        {missing.length > 0 && (
          <ul ref={list} className="divide-y divide-line border-y border-line">
            {missing.map((point) => (
              <li key={point} className="py-4">
                <p className="text-[1.0625rem] font-bold">{pointName(point)}</p>
                {point === LISTING_POINT.END ? (
                  <End
                    listing={listing}
                    hourCycle={hourCycle}
                    says={says?.end}
                    isFinal={isFinal}
                    onEnd={onEnd}
                    onDone={goOn}
                  />
                ) : (
                  <>
                    <p className="max-w-xl text-mute">{missingWords(point, listing)}</p>
                    <div className="flex flex-wrap items-center gap-x-7">
                      <Go {...wayTo(point)}>{BUTTONS[point]}</Go>
                      {point === LISTING_POINT.AGE && (
                        <AllAges says={says?.allAges} onPress={onAllAges} onDone={goOn} />
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <details className="fold mt-3">
            <summary className="flex min-h-11 cursor-pointer items-center gap-3">
              What is done
              <span className="fold-mark font-bold underline underline-offset-4" />
            </summary>
            <dl className="grid gap-3 pt-2 pb-3">
              {done.map((point) => (
                <div key={point}>
                  <dt className="text-mute">{pointName(point)}</dt>
                  <dd className="font-semibold break-words">{doneWords(point, listing)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
      <Preview card={card} now={now} />
    </section>
  );
};

const Go = ({ children, ...way }: Way & { children: ReactNode }) => {
  if ('press' in way) {
    return <TextButton onClick={way.press}>{children}</TextButton>;
  }
  return (
    <ActionLink href={way.href} {...(way.newTab && { target: '_blank', rel: 'noreferrer' })}>
      {children}
      {way.newTab && <span className="sr-only"> (new tab)</span>}
    </ActionLink>
  );
};

const AllAges = ({
  says,
  onPress,
  onDone,
}: {
  says?: Says;
  onPress(): Promise<unknown>;
  onDone(): void;
}) => {
  const { busy, error, run } = useAction();
  return (
    <>
      <TextButton busy={busy} onClick={async () => (await run(onPress, says)) && onDone()}>
        All ages may come
      </TextButton>
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </>
  );
};

/** The one point that is answered on the spot, because we have guessed it. */
const End = ({
  listing,
  hourCycle,
  says,
  isFinal,
  onEnd,
  onDone,
}: Pick<Props, 'listing' | 'hourCycle' | 'isFinal' | 'onEnd'> & {
  says?: Says;
  onDone(): void;
}) => {
  const { times, timezone, endsAt } = listing;
  // Null while nobody is saying another time
  const [time, setTime] = useState<string | null>(null);
  const { busy, error, run, clearError } = useAction();
  const { form, opener } = useInPlace(time !== null);
  const send = async (said: string | null) => (await run(() => onEnd(said), says)) && onDone();
  const wrong = time === null ? null : endProblem(times, time, timezone);
  const hint = [
    time && !wrong && `That is ${formatDayTime(endAt(times, time, timezone), timezone)}.`,
    isFinal && 'You can say it once, because buyers plan their way home by it.',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      <p className="max-w-xl text-mute">{missingWords(LISTING_POINT.END, listing)}</p>
      {time === null ? (
        <div className="flex flex-wrap items-center gap-x-7">
          {endsAt !== null && (
            <TextButton busy={busy} onClick={() => void send(null)}>
              Yes, that is right
            </TextButton>
          )}
          <TextButton ref={opener} disabled={busy} onClick={() => setTime(endTimeOf(times) ?? '')}>
            {endsAt === null ? 'Say when it ends' : 'It ends at another time'}
          </TextButton>
        </div>
      ) : (
        <form
          ref={form}
          className="mt-3 grid max-w-56 gap-4"
          onSubmit={(submitted) => {
            submitted.preventDefault();
            void send(time);
          }}
        >
          <TimePicker
            label="Ends at"
            value={time}
            hourCycle={hourCycle}
            hint={hint || undefined}
            error={wrong}
            onChange={setTime}
          />
          <SaveOrCancel
            busy={busy}
            disabled={!time || wrong !== null}
            onCancel={() => {
              clearError();
              setTime(null);
            }}
          />
        </form>
      )}
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </>
  );
};

/** One card in a row of them, as on a phone. Nothing in it can be pressed, and whoever hears the page has heard all of it already. */
const Preview = ({ card, now }: { card: ListedEvent; now: string }) => (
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
