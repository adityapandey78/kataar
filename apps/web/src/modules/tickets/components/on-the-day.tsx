import { VISIT_KIND, visitKindOf } from '@kataar/shared';
import { outingTimes, validUntilText } from '@/common/helpers/visit-text';
import type { VisitFact } from '@/common/types/helpers';
import type { Ticket } from '@/modules/tickets/types/tickets';

/** Nothing for a concert, whose ticket says all of it. */
export const OnTheDay = ({ event }: Pick<Ticket, 'event'>) => {
  const facts = [...outingTimes(event, event.timezone), ...listFactsOfKind(event)];
  const validUntil = validUntilText(event, event.timezone);
  if (facts.length === 0 && !validUntil) {
    return null;
  }
  return (
    <div className="mt-7 max-w-md border-t border-line pt-4">
      {validUntil && (
        <p className="mb-3 text-lg font-bold">Good for one visit, any day until {validUntil}.</p>
      )}
      <dl className="grid gap-3">
        {facts.map(({ term, text }) => (
          <div key={term}>
            <dt className="text-mute">{term}</dt>
            <dd className="text-lg leading-snug font-semibold break-words">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

const listFactsOfKind = (event: Ticket['event']): VisitFact[] => {
  const { bring, openingHours } = event;
  switch (visitKindOf(event)) {
    case VISIT_KIND.TAKE_PART:
      return bring.length > 0 ? [{ term: 'Bring', text: bring.join(', ') }] : [];
    case VISIT_KIND.DROP_IN:
      return openingHours ? [{ term: 'Open', text: openingHours }] : [];
    case VISIT_KIND.WATCH:
      return [];
  }
};
