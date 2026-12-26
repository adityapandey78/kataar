import { SHELF_NAME } from '@kataar/shared';
import { SHELF_TITLES } from '@/common/constants/shelf-titles';
import { rangeInWords } from '@/common/helpers/calendar';
import { languageName } from '@/common/helpers/languages';
import { LeadRow, LineList, PosterRow } from '@/modules/explore/components/event-rows';
import { Shelf } from '@/modules/explore/components/shelf';
import { TileShelf } from '@/modules/explore/components/tile-shelf';
import { WeekendShelf } from '@/modules/explore/components/weekend-shelf';
import { NAMED_DAY } from '@/modules/explore/constants/filters';
import { EVENT_LINE } from '@/modules/explore/constants/page';
import { SHELF_FILTERS } from '@/modules/explore/constants/shelves';
import { exploreHref } from '@/modules/explore/helpers/address';
import { toDayRange } from '@/modules/explore/helpers/day-range';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { PICKED_DESCRIPTION } from '@/modules/explore/helpers/title';
import type { NamedShelfProps, TopShelvesProps } from '@/modules/explore/types/components';
import type { ShelvesAnswer } from '@/modules/explore/types/explore';

/** `/explore/how` speaks of "from the top of the page to its end", and `fillShelves` of the API fills them so. No two that look the same stand one after the other. */
export const TopShelves = ({ filters, shelves, counts }: TopShelvesProps) => {
  const { weekend, picked, affordable, forChildren, nextWeekend, now } = shelves;
  return (
    <>
      {weekend && <WeekendShelf filters={filters} weekend={weekend} now={now} />}
      <NamedShelf
        name={SHELF_NAME.PICKED}
        subtitle={PICKED_DESCRIPTION}
        filters={filters}
        events={picked}
      >
        <LeadRow events={picked} now={now} />
      </NamedShelf>
      <NamedShelf
        name={SHELF_NAME.AFFORDABLE}
        subtitle="The cheapest ticket, with the booking fee already in it"
        filters={filters}
        events={affordable}
      >
        <LineList events={affordable} line={EVENT_LINE.PRICE} />
      </NamedShelf>
      {counts && <TileShelf filters={filters} counts={counts} />}
      <NamedShelf
        name={SHELF_NAME.FOR_CHILDREN}
        subtitle="Made for them. You may enjoy it too."
        filters={filters}
        events={forChildren}
      >
        <PosterRow events={forChildren} now={now} />
      </NamedShelf>
      <NamedShelf
        name={SHELF_NAME.NEXT_WEEKEND}
        subtitle={rangeInWords(toDayRange(NAMED_DAY.NEXT_WEEKEND, Date.parse(now)))}
        filters={filters}
        events={nextWeekend}
      >
        <LineList events={nextWeekend} line={EVENT_LINE.DAY} />
      </NamedShelf>
      <LaterShelves filters={filters} shelves={shelves} />
    </>
  );
};

const LaterShelves = ({
  filters,
  shelves: { fresh, festivals, outdoors, inLanguage, now },
}: Pick<TopShelvesProps, 'filters' | 'shelves'>) => (
  <>
    <NamedShelf
      name={SHELF_NAME.FRESH}
      subtitle="Went on sale in the last 7 days"
      filters={filters}
      events={fresh}
    >
      <PosterRow events={fresh} now={now} />
    </NamedShelf>
    <NamedShelf
      name={SHELF_NAME.FESTIVALS}
      subtitle="Book the train before it is full"
      filters={filters}
      events={festivals}
    >
      <LineList events={festivals} line={EVENT_LINE.DATE} />
    </NamedShelf>
    <NamedShelf
      name={SHELF_NAME.OUTDOORS}
      subtitle="Treks, runs and more"
      filters={filters}
      events={outdoors}
    >
      <PosterRow events={outdoors} now={now} />
    </NamedShelf>
    {inLanguage && (
      <Shelf
        title={`In ${languageName(inLanguage.language)}`}
        subtitle="Where nobody has to translate"
        href={exploreHref({ ...filters, language: inLanguage.language })}
      >
        <LineList events={inLanguage.events} line={EVENT_LINE.DATE} />
      </Shelf>
    )}
  </>
);

export const OtherCitiesShelf = ({ shelves: { elsewhere, now } }: { shelves: ShelvesAnswer }) =>
  elsewhere.length > 0 && (
    <Shelf
      title="Elsewhere in India"
      subtitle="Worth a train ride"
      href={exploreHref(NO_FILTERS)}
      linkText="See every city"
    >
      <PosterRow events={elsewhere} now={now} />
    </Shelf>
  );

const NamedShelf = ({ name, subtitle, filters, events, children }: NamedShelfProps) =>
  events.length > 0 && (
    <Shelf
      title={SHELF_TITLES[name]}
      subtitle={subtitle}
      href={exploreHref({ ...filters, ...SHELF_FILTERS[name] })}
    >
      {children}
    </Shelf>
  );
