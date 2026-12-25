'use client';
import { ShowCard } from '@/common/components/show-card';
import { useAnswer } from '@/common/hooks/use-answer';
import type { MyTicket } from '@/common/services/my-tickets';
import { moreShows } from '@/modules/tickets/helpers/more-shows';
import { storeHomeQuestion } from '@/modules/tickets/services/tickets-api';

/** What else a store they know has on. An extra: when it does not load, nobody is told. */
export const MoreFrom = ({
  store: { name, slug },
  without,
}: {
  store: MyTicket['store'];
  without: ReadonlySet<string>;
}) => {
  const { data: home } = useAnswer(storeHomeQuestion(slug));
  const others = moreShows(home?.events ?? [], without);
  if (!home || others.length === 0) {
    return null;
  }
  return (
    <section>
      <h2 className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:mb-8 lg:text-3xl">
        More from {name}
      </h2>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7">
        {others.map((event) => (
          <li key={event.id}>
            <ShowCard slug={slug} event={event} now={home.now} />
          </li>
        ))}
      </ul>
    </section>
  );
};
