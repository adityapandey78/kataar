import { OUTING_LEVEL, outingLevelOf } from '@kataar/shared';
import { LevelBars } from '@/common/components/level-bars';
import { OutingFacts } from '@/common/components/outing-facts';
import { OPEN_TERM } from '@/common/constants/visit';
import { goodUntil, outingTimes, visitFacts } from '@/common/helpers/visit-words';
import type { EventDetails } from '@/common/types/event';
import { Fact } from '@/modules/event/components/fact';

/** Before anybody chooses a ticket: can I come along, and when is it open? */
export const VisitGlance = ({ event }: { event: EventDetails }) => {
  const level = outingLevelOf(event);
  if (level) {
    return (
      <>
        <OutingFacts event={{ ...event, level }} className="mt-4 text-lg" />
        {(level === OUTING_LEVEL.FITNESS || level === OUTING_LEVEL.EXPERIENCE) && (
          <p className="mt-3 max-w-xl text-lg leading-snug">
            Trouble with heart, lungs or knees, or pregnant? Ask your doctor and the organizer
            before you book.
          </p>
        )}
      </>
    );
  }
  const [open] = visitFacts(event).filter(({ term }) => term === OPEN_TERM);
  return open ? (
    <div className="mt-5">
      <h2 className="font-semibold text-mute">Open</h2>
      <p className="text-lg font-semibold break-words">{open.words}</p>
      {goodUntil(event, event.venue.timezone) && (
        <p className="text-mute">One ticket, any one day you like.</p>
      )}
    </div>
  ) : null;
};

/** What people read who take part, in the words of its organizer. */
export const VisitFacts = ({ event }: { event: EventDetails }) => {
  const level = outingLevelOf(event);
  const facts = [...outingTimes(event, event.venue.timezone), ...visitFacts(event)];
  return facts.map(({ term, name, words }) => (
    <Fact key={term} term={term}>
      {name && (
        <strong className="flex items-center gap-2">
          {level && <LevelBars level={level} />}
          {name}
        </strong>
      )}
      <span className="break-words">{words}</span>
    </Fact>
  ));
};
