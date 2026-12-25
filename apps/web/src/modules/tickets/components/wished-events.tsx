'use client';
import { type ReactNode, useEffect, useRef } from 'react';
import { ShowCard } from '@/common/components/show-card';
import { TextButton } from '@/common/components/text-button';
import { WISH_LIST } from '@/common/constants/progress';
import { cardDays } from '@/common/helpers/event-days';
import { useAnswer } from '@/common/hooks/use-answer';
import { useWish, useWishes } from '@/common/hooks/use-wishes';
import { type WishedEvents as Answer, wishedEventsQuestion } from '@/common/services/wishes';

type Wished = Answer['events'][number];

/** What they keep for later, without what is over. An extra: when it does not load, nobody is told. */
export const WishedEvents = ({ email }: { email: string }) => {
  const { saved, waits } = useWishes(email);
  const { data } = useAnswer(wishedEventsQuestion(email));
  if (!data) {
    return null;
  }
  const { events, now } = data;
  return (
    <>
      <Kept
        id="waits"
        title="We tell you about"
        now={now}
        events={events.filter(({ id }) => waits.includes(id))}
        under={(event) => <StopTelling event={event} />}
      />
      <Kept
        id="saved"
        title="Saved"
        now={now}
        events={events.filter(({ id }) => saved.includes(id))}
      />
    </>
  );
};

const Kept = ({
  id,
  title,
  now,
  events,
  under,
}: {
  id: string;
  title: string;
  now: string;
  events: Wished[];
  under?(event: Wished): ReactNode;
}) => {
  const section = useRef<HTMLElement>(null);
  const shown = events.length > 0;
  useEffect(() => {
    // The browser looked for this place before it was there
    if (shown && location.hash === `#${id}`) {
      section.current?.scrollIntoView();
    }
  }, [shown, id]);
  const before = useRef(0);
  useEffect(() => {
    // Taken off: the card went away with its button, so the keyboard starts again at the top of the page
    if (events.length < before.current && document.activeElement === document.body) {
      document.getElementById('main')?.focus({ preventScroll: true });
    }
    before.current = events.length;
  }, [events.length]);
  if (!shown) {
    return null;
  }
  return (
    <section ref={section} id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <h2
        id={`${id}-title`}
        className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:mb-8 lg:text-3xl"
      >
        {title}
      </h2>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7">
        {events.map((event) => (
          <li key={event.id} className="min-w-0">
            <ShowCard
              canSave
              slug={event.store.slug}
              event={event}
              now={now}
              storeName={event.store.name}
              when={event.cancelled ? `Cancelled: ${cardDays(event, now)}` : undefined}
            />
            {under?.(event)}
          </li>
        ))}
      </ul>
    </section>
  );
};

const StopTelling = ({ event }: { event: Wished }) => {
  const { busy, check, press } = useWish(WISH_LIST.WAITS, event, { storeSlug: null });
  return (
    <>
      <TextButton busy={busy} onClick={press} className="mt-1">
        Stop telling me<span className="sr-only"> about {event.name}</span>
      </TextButton>
      {check}
    </>
  );
};
