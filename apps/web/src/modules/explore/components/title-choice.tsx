import { type CSSProperties, Fragment, type Ref } from 'react';
import { WordChoice, WordDays } from '@/common/components/controls';
import { type DayRange, todayIn } from '@/common/helpers/calendar';
import { TITLE_PART } from '@/modules/explore/constants/page';
import { ANY, categoryChoices, cityChoices, ofCategory } from '@/modules/explore/helpers/choices';
import { WHEN_NAMES } from '@/modules/explore/helpers/filters';
import { monthChoices, monthOf, wholeMonth } from '@/modules/explore/helpers/months';
import { type TitlePart, titleParts } from '@/modules/explore/helpers/title';
import { type Counts, type Filters, NAMED_DAYS, type NamedDays } from '@/modules/explore/types';

const WHEN_OPTIONS = [
  { value: ANY, label: 'Any day' },
  ...NAMED_DAYS.map((value) => ({ value, label: WHEN_NAMES[value] })),
];

/** Beyond this it takes a smaller size, or it would fill a phone. */
const LONG = 30;

interface Props {
  heading?: Ref<HTMLHeadingElement>;
  filters: Filters;
  /** The name we know for the chosen city. */
  city: string | null;
  counts: Counts | null;
  now: number;
  /** Its days are chosen by the month. */
  byMonth?: boolean;
  /** With a handful of events only another city is worth a press. */
  onlyCity?: boolean;
  /** The page is on its way. The one that replaces it must not do this again. */
  arriving?: boolean;
  onChange(next: Filters): void;
}

/** What this list is, in a sentence. Its words are also what changes it. */
export const TitleChoice = ({
  heading,
  filters,
  city,
  counts,
  now,
  byMonth = false,
  onlyCity = false,
  arriving = false,
  onChange,
}: Props) => {
  const parts = titleParts(filters, city, now, byMonth).filter(
    ({ part }) => !onlyCity || part !== TITLE_PART.WHEN,
  );
  const sentence = parts.map(({ before, words }) => before + words).join('');
  const longest = Math.max(...sentence.split(' ').map((one) => one.length));
  const word = ({ part, words, set }: TitlePart) => {
    switch (part) {
      case TITLE_PART.WHAT:
        if (onlyCity) {
          return words;
        }
        return (
          <WordChoice
            title="What would you like to do?"
            shown={words}
            set={set}
            tiles
            // A type is none of them, so its category can be chosen as well
            value={filters.category ?? filters.type ?? ANY}
            find={() => categoryChoices(counts, filters.category)}
            onChange={(category) => onChange(ofCategory(filters, category))}
          />
        );
      case TITLE_PART.WHERE:
        return (
          <WordChoice
            title="Which city?"
            shown={words}
            set={set}
            search="City or suburb"
            nothing="We do not know this city yet."
            // One that nobody knows is still chosen, and "Across India" takes it away
            value={city ?? filters.city ?? ANY}
            find={(typed) => cityChoices(counts, typed)}
            onChange={(chosen) => onChange({ ...filters, city: chosen || null })}
          />
        );
      case TITLE_PART.WHEN:
        if (byMonth) {
          return (
            <WordChoice
              title="Which month?"
              shown={words}
              set={set}
              value={monthOf(filters.when) ?? ANY}
              find={() =>
                monthChoices(
                  counts?.months ?? [],
                  monthOf(filters.when),
                  todayIn('Asia/Kolkata', now),
                )
              }
              onChange={(month) => onChange({ ...filters, when: month ? wholeMonth(month) : null })}
            />
          );
        }
        return (
          <WordDays
            title="When?"
            shown={words}
            set={set}
            min={todayIn()}
            options={WHEN_OPTIONS}
            value={filters.when ?? ANY}
            onChange={(when) =>
              onChange({ ...filters, when: (when || null) as NamedDays | DayRange | null })
            }
          />
        );
    }
  };
  return (
    <h1
      ref={heading}
      tabIndex={-1}
      className={`display explore-title ${arriving ? 'rise' : ''}`}
      data-long={sentence.length > LONG || undefined}
      style={{ '--letters': longest } as CSSProperties}
    >
      {parts.map((part, place) => (
        // By its part, so that a word stays the same button, with the keyboard on it, when the sentence turns round
        <Fragment key={part.part}>
          {part.before.replace(',', '')}
          {/* The comma never begins a line */}
          <span className="whitespace-nowrap">
            {word(part)}
            {parts[place + 1]?.before.startsWith(',') && ','}
          </span>
        </Fragment>
      ))}
    </h1>
  );
};
