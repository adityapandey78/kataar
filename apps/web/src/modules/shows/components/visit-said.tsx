import { type EventKind, isForChildren, SETTING, settingOf, type Visit } from '@kataar/shared';
import { SETTING_NAMES } from '@/common/constants/visit';
import { visitFacts } from '@/common/helpers/visit-words';

/** What an organizer has said so far, as buyers read it, and below it what only the filters on Explore ask. */
export const VisitSaid = ({ event }: { event: EventKind & Visit }) => {
  const facts = visitFacts(event);
  const setting = settingOf(event);
  const held = [
    setting && (setting === SETTING.BOTH ? 'Indoors and outdoors' : SETTING_NAMES[setting]),
    isForChildren(event) && 'Made for children',
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <>
      {facts.length > 0 && (
        <dl className="grid gap-3">
          {facts.map(({ term, name, words }) => (
            <div key={term}>
              <dt className="text-mute">{term}</dt>
              <dd className="max-w-xl break-words">
                {name && <strong className="block text-lg">{name}</strong>}
                {words}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {held && <p className={facts.length > 0 ? 'mt-3 text-lg' : 'text-lg'}>{held}</p>}
      {facts.length === 0 && !held && (
        <p className="text-mute">You have not said where it is held, indoors or outdoors.</p>
      )}
    </>
  );
};
