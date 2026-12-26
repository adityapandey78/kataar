import { OUTING_LEVEL, outingLevelOf } from '@kataar/shared';
import { LevelBars } from '@/common/components/level-bars';
import { OutingFacts } from '@/common/components/outing-facts';
import { OPEN_TERM } from '@/common/constants/visit';
import { validUntilText, outingTimes, visitFacts } from '@/common/helpers/visit-text';
import type { EventDetails } from '@/common/types/event';
import { Fact } from '@/modules/event/components/fact';

export const VisitSummary = ({ event }: { event: EventDetails }) => {
  const level = outingLevelOf(event);
  if (level) {
    const isDemanding = level === OUTING_LEVEL.FITNESS || level === OUTING_LEVEL.EXPERIENCE;
    return (
      <>
        <OutingFacts event={{ ...event, level }} className="mt-4 text-lg" />
        {isDemanding && (
          <p className="mt-3 max-w-xl text-lg leading-snug">
            Trouble with heart, lungs or knees, or pregnant? Ask your doctor and the organizer
            before you book.
          </p>
        )}
      </>
    );
  }
  const openingHours = visitFacts(event).find(({ term }) => term === OPEN_TERM);
  if (!openingHours) {
    return null;
  }
  return (
    <div className="mt-5">
      <h2 className="font-semibold text-mute">Open</h2>
      <p className="text-lg font-semibold break-words">{openingHours.text}</p>
      {validUntilText(event, event.venue.timezone) && (
        <p className="text-mute">One ticket, any one day you like.</p>
      )}
    </div>
  );
};

export const VisitFacts = ({ event }: { event: EventDetails }) => {
  const level = outingLevelOf(event);
  const facts = [...outingTimes(event, event.venue.timezone), ...visitFacts(event)];
  return facts.map(({ term, name, text }) => (
    <Fact key={term} term={term}>
      {name && (
        <strong className="flex items-center gap-2">
          {level && <LevelBars level={level} />}
          {name}
        </strong>
      )}
      <span className="break-words">{text}</span>
    </Fact>
  ));
};
