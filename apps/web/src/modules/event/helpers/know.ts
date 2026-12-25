import type { EventDetails, Json } from '@kataar/shared';
import { ageInWords } from '@/common/helpers/age';
import { languagesInWords } from '@/common/helpers/languages';

type Known = Pick<Json<EventDetails>, 'minAge' | 'languages' | 'venue' | 'sections'>;

const NAMED = 3;

/** Who may come and in which language, in one line. Null: the organizer named neither. */
export const atAGlance = ({
  minAge,
  languages,
}: Pick<Known, 'minAge' | 'languages'>): string | null => {
  const parts = [
    minAge !== null && ageInWords(minAge),
    languages.length > 0 && `In ${languagesInWords(languages)}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join('. ') : null;
};

/** The gates in their order, each with whom it lets in. */
export const gatesOf = ({ venue, sections }: Pick<Known, 'venue' | 'sections'>) =>
  venue.gates.map((gate) => {
    const own = sections.filter(({ gateId }) => gateId === gate.id).map(({ name }) => name);
    return {
      ...gate,
      lets:
        own.length > NAMED
          ? `For ${own.length} sections`
          : own.length > 0 && `For ${new Intl.ListFormat('en-IN').format(own)}`,
    };
  });
