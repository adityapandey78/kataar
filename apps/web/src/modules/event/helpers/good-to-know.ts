import { ageInWords } from '@/common/helpers/age';
import { formatList } from '@/common/helpers/format';
import { languagesInWords } from '@/common/helpers/languages';
import type { EntryDetails } from '@/modules/event/types/helpers';

const MAX_NAMED_SECTIONS = 3;

/** Who may come and in which language, in one line. Null: the organizer named neither. */
export const formatAgeAndLanguages = ({
  minAge,
  languages,
}: Pick<EntryDetails, 'minAge' | 'languages'>): string | null => {
  const parts = [
    minAge !== null && ageInWords(minAge),
    languages.length > 0 && `In ${languagesInWords(languages)}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join('. ') : null;
};

export const describeGates = ({ venue, sections }: Pick<EntryDetails, 'venue' | 'sections'>) =>
  venue.gates.map((gate) => {
    const sectionNames = sections
      .filter(({ gateId }) => gateId === gate.id)
      .map(({ name }) => name);
    return {
      ...gate,
      admits:
        sectionNames.length > MAX_NAMED_SECTIONS
          ? `For ${sectionNames.length} sections`
          : sectionNames.length > 0 && `For ${formatList(sectionNames)}`,
    };
  });
