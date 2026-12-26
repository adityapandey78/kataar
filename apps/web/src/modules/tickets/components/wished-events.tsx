'use client';
import type { ReactNode } from 'react';
import { PosterShelf } from '@/common/components/poster-shelf';
import { ShowCard } from '@/common/components/show-card';
import { TextButton } from '@/common/components/text-button';
import { WISH_LIST } from '@/common/constants/progress';
import { cardDatesText } from '@/common/helpers/event-days';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { useWish, useWishes } from '@/common/hooks/use-wishes';
import { wishedEventsQuery } from '@/common/services/wishes';
import { useFocusAfterRemoval } from '@/modules/tickets/hooks/use-focus-after-removal';
import { useScrollToHash } from '@/modules/tickets/hooks/use-scroll-to-hash';
import type { WishedEvent } from '@/modules/tickets/types/components';

/** An extra: when it does not load, nobody is told. */
export const WishedEvents = ({ email }: { email: string }) => {
  const { saved, waits } = useWishes(email);
  const { data } = useApiQuery(wishedEventsQuery(email));
  if (!data) {
    return null;
  }
  const { events, now } = data;
  return (
    <>
      <WishedSection
        id="waits"
        title="We tell you about"
        now={now}
        events={events.filter(({ id }) => waits.includes(id))}
        renderAction={(event) => <StopMailsButton event={event} />}
      />
      <WishedSection
        id="saved"
        title="Saved"
        now={now}
        events={events.filter(({ id }) => saved.includes(id))}
      />
    </>
  );
};

const WishedSection = ({
  id,
  title,
  now,
  events,
  renderAction,
}: {
  /** The address leads here with it: `#saved`. */
  id: string;
  title: string;
  now: string;
  events: WishedEvent[];
  renderAction?(event: WishedEvent): ReactNode;
}) => {
  const hasEvents = events.length > 0;
  const sectionRef = useScrollToHash(id, hasEvents);
  useFocusAfterRemoval(events.length);
  if (!hasEvents) {
    return null;
  }
  return (
    <PosterShelf ref={sectionRef} id={id} title={title} className="scroll-mt-24">
      {events.map((event) => (
        <li key={event.id} className="min-w-0">
          <ShowCard
            canSave
            slug={event.store.slug}
            event={event}
            now={now}
            storeName={event.store.name}
            dateText={event.cancelled ? `Cancelled: ${cardDatesText(event, now)}` : undefined}
          />
          {renderAction?.(event)}
        </li>
      ))}
    </PosterShelf>
  );
};

const StopMailsButton = ({ event }: { event: WishedEvent }) => {
  const { busy, check, toggle } = useWish(WISH_LIST.WAITS, event, { storeSlug: null });
  return (
    <>
      <TextButton busy={busy} onClick={toggle} className="mt-1">
        Stop telling me<span className="sr-only"> about {event.name}</span>
      </TextButton>
      {check}
    </>
  );
};
