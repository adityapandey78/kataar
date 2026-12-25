import { VISIT_KIND, visitKindOf } from '@kataar/shared';
import { goodUntil, outingTimes } from '@/common/helpers/visit-words';
import type { Ticket } from '@/modules/tickets/types/tickets';

/** What somebody who takes part or drops in looks up on the day. Nothing for a concert, whose ticket says all of it. */
export const OnTheDay = ({ event }: Pick<Ticket, 'event'>) => {
  const kind = visitKindOf(event);
  const until = goodUntil(event, event.timezone);
  const facts = [
    ...outingTimes(event, event.timezone),
    ...(kind === VISIT_KIND.TAKE_PART && event.bring.length > 0
      ? [{ term: 'Bring', words: event.bring.join(', ') }]
      : []),
    ...(kind === VISIT_KIND.DROP_IN && event.openingHours
      ? [{ term: 'Open', words: event.openingHours }]
      : []),
  ];
  if (facts.length === 0 && !until) {
    return null;
  }
  return (
    <div className="mt-7 max-w-md border-t border-line pt-4">
      {until && (
        <p className="mb-3 text-lg font-bold">Good for one visit, any day until {until}.</p>
      )}
      <dl className="grid gap-3">
        {facts.map(({ term, words }) => (
          <div key={term}>
            <dt className="text-mute">{term}</dt>
            <dd className="text-lg leading-snug font-semibold break-words">{words}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
