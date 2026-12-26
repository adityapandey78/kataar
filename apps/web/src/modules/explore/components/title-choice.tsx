import { type CSSProperties, Fragment } from 'react';
import { InlineDaysSelect, InlineSelect } from '@/common/components/controls';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { todayIn } from '@/common/helpers/calendar';
import type { DayRange } from '@/common/types/helpers';
import { WHEN_NAMES } from '@/modules/explore/constants/filter-names';
import { NAMED_DAYS, type NamedDays } from '@/modules/explore/constants/filters';
import { TITLE_PART } from '@/modules/explore/constants/page';
import {
  ANY,
  categoryChoices,
  chooseCategory,
  cityChoices,
} from '@/modules/explore/helpers/choices';
import { findWholeMonth, getMonthRange, monthChoices } from '@/modules/explore/helpers/months';
import { buildTitleParts } from '@/modules/explore/helpers/title';
import type { TitleChoiceProps, TitleWordProps } from '@/modules/explore/types/components';

const WHEN_OPTIONS = [
  { value: ANY, label: 'Any day' },
  ...NAMED_DAYS.map((value) => ({ value, label: WHEN_NAMES[value] })),
];

/** A longer title takes a smaller size, or it would fill a phone. */
const MAX_LARGE_LENGTH = 30;

export const TitleChoice = ({ headingRef, isLoading, ...wordProps }: TitleChoiceProps) => {
  const { filters, city, now, isByMonth, canOnlyChangeCity } = wordProps;
  const parts = buildTitleParts(filters, city, now, isByMonth).filter(
    ({ part }) => !(canOnlyChangeCity && part === TITLE_PART.WHEN),
  );
  const title = parts.map(({ connector, text }) => connector + text).join('');
  const longestWordLength = Math.max(...title.split(' ').map((word) => word.length));
  return (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className={`display explore-title ${isLoading ? 'rise' : ''}`}
      data-long={title.length > MAX_LARGE_LENGTH || undefined}
      style={{ '--letters': longestWordLength } as CSSProperties}
    >
      {parts.map((titlePart, index) => (
        // By its part, so that a word stays the same button, with the keyboard on it, when the sentence turns round
        <Fragment key={titlePart.part}>
          {titlePart.connector.replace(',', '')}
          {/* The comma never begins a line */}
          <span className="whitespace-nowrap">
            <TitleWord {...wordProps} titlePart={titlePart} />
            {parts[index + 1]?.connector.startsWith(',') && ','}
          </span>
        </Fragment>
      ))}
    </h1>
  );
};

const TitleWord = (props: TitleWordProps) => {
  switch (props.titlePart.part) {
    case TITLE_PART.WHAT:
      return props.canOnlyChangeCity ? props.titlePart.text : <CategoryWord {...props} />;
    case TITLE_PART.WHERE:
      return <CityWord {...props} />;
    case TITLE_PART.WHEN:
      return props.isByMonth ? <MonthWord {...props} /> : <DaysWord {...props} />;
  }
};

const CategoryWord = ({ titlePart, filters, counts, onChange }: TitleWordProps) => (
  <InlineSelect
    title="What would you like to do?"
    valueText={titlePart.text}
    isActive={titlePart.isChosen}
    tiles
    // A type is none of them, so its category can be chosen as well
    value={filters.category ?? filters.type ?? ANY}
    findOptions={() => categoryChoices(counts, filters.category)}
    onChange={(category) => onChange(chooseCategory(filters, category))}
  />
);

const CityWord = ({ titlePart, filters, city, counts, onChange }: TitleWordProps) => (
  <InlineSelect
    title="Which city?"
    valueText={titlePart.text}
    isActive={titlePart.isChosen}
    searchLabel="City or suburb"
    emptyText="We do not know this city yet."
    // One that nobody knows is still chosen, and "Across India" takes it away
    value={city ?? filters.city ?? ANY}
    findOptions={(typed) => cityChoices(counts, typed)}
    onChange={(chosenCity) => onChange({ ...filters, city: chosenCity || null })}
  />
);

const MonthWord = ({ titlePart, filters, counts, now, onChange }: TitleWordProps) => {
  const chosenMonth = findWholeMonth(filters.when);
  return (
    <InlineSelect
      title="Which month?"
      valueText={titlePart.text}
      isActive={titlePart.isChosen}
      value={chosenMonth ?? ANY}
      findOptions={() =>
        monthChoices(counts?.months ?? [], chosenMonth, todayIn(INDIA_TIME_ZONE, now))
      }
      onChange={(month) => onChange({ ...filters, when: month ? getMonthRange(month) : null })}
    />
  );
};

const DaysWord = ({ titlePart, filters, onChange }: TitleWordProps) => (
  <InlineDaysSelect
    title="When?"
    valueText={titlePart.text}
    isActive={titlePart.isChosen}
    min={todayIn()}
    options={WHEN_OPTIONS}
    value={filters.when ?? ANY}
    onChange={(when) =>
      onChange({ ...filters, when: (when || null) as NamedDays | DayRange | null })
    }
  />
);
