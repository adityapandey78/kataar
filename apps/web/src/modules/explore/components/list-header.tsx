import type { CSSProperties } from 'react';
import { isListOfOutings } from '@kataar/shared';
import { CategoryDrawing } from '@/modules/explore/components/category-drawing';
import { CategoryRow } from '@/modules/explore/components/category-row';
import { FilterMenu } from '@/modules/explore/components/filter-menu';
import { LevelButtons } from '@/modules/explore/components/level-buttons';
import { SearchBox } from '@/modules/explore/components/search-box';
import { TitleChoice } from '@/modules/explore/components/title-choice';
import { TypeLinks } from '@/modules/explore/components/type-links';
import { LIST_LAYOUT } from '@/modules/explore/constants/page';
import { findListCategory } from '@/modules/explore/helpers/filters';
import { chooseLayout, needsFilterMenu } from '@/modules/explore/helpers/page-layout';
import { describeList } from '@/modules/explore/helpers/title';
import type { ListHeaderProps } from '@/modules/explore/types/components';

export const ListHeader = ({
  headingRef,
  filters,
  city,
  counts,
  now,
  eventCount,
  hasFewEvents,
  isLoading,
  onChange,
  onFollow,
}: ListHeaderProps) => {
  const category = findListCategory(filters);
  const isByMonth = chooseLayout(filters, counts) === LIST_LAYOUT.MONTHS;
  const description = describeList(filters, now, isByMonth);
  return (
    // The page that brings the events replaces this one, and would close an open list and lose what was typed or pressed
    <div inert={isLoading} className="contents">
      {category && <CategoryDrawing key={category} category={category} isWaiting={isLoading} />}
      <TitleChoice
        headingRef={headingRef}
        filters={filters}
        city={city}
        counts={counts}
        now={now}
        isByMonth={isByMonth}
        canOnlyChangeCity={hasFewEvents}
        isLoading={isLoading}
        onChange={onChange}
      />
      {description && (
        <p
          className={`mt-4 max-w-2xl text-lg text-mute ${isLoading ? 'rise' : ''}`}
          style={{ '--i': 1 } as CSSProperties}
        >
          {description}
        </p>
      )}
      {isListOfOutings(filters) && (
        <>
          <p className="mt-1 max-w-2xl text-lg text-mute">
            Each card says how hard it is. Please believe it.
          </p>
          <LevelButtons filters={filters} onChange={onChange} />
        </>
      )}
      <TypeLinks filters={filters} counts={counts} onChange={onChange} />
      {!hasFewEvents && (
        <>
          <div className="explore-tools">
            <SearchBox
              filters={filters}
              city={city}
              onSearch={(q) => onChange({ ...filters, q })}
              onFollow={onFollow}
            />
            {needsFilterMenu(filters, counts) && (
              <FilterMenu
                filters={filters}
                counts={counts}
                eventCount={eventCount}
                onChange={onChange}
              />
            )}
          </div>
          <CategoryRow filters={filters} counts={counts} onChange={onChange} />
        </>
      )}
    </div>
  );
};
