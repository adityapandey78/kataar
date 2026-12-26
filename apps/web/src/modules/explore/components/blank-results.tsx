import { BlankText } from '@/common/components/blank-text';
import { BlankShowCard } from '@/common/components/show-card';
import { Loading } from '@/common/components/waiting';
import { CARD_SHAPE } from '@/common/constants/looks';
import { MonthStrip } from '@/modules/explore/components/month-list';
import {
  LIST_LAYOUT,
  type ListLayout,
  POSTER_GRID_CLASS,
  ROW_GRID_CLASS,
  STRIP_DAY,
} from '@/modules/explore/constants/page';
import type { BlankCardsProps } from '@/modules/explore/types/components';

/** Names are not all as long as each other. */
const BLANK_CARDS = [
  ['82%', '56%'],
  ['64%', '70%'],
  ['90%', '48%'],
  ['58%', '62%'],
  ['74%', '54%'],
  ['88%', '66%'],
  ['52%', '58%'],
  ['78%', '50%'],
] as const;
const CARDS_PER_DAY = 4;
const CARDS_PER_MONTH = 3;
const BLANK_MONTH_DAYS = Array.from({ length: 31 }, () => STRIP_DAY.ORDINARY);

export const BlankResults = ({ layout }: { layout: ListLayout }) => (
  <Loading what="events" isMain>
    <BlankList layout={layout} />
  </Loading>
);

const BlankList = ({ layout }: { layout: ListLayout }) => {
  switch (layout) {
    case LIST_LAYOUT.DAYS:
    case LIST_LAYOUT.WEEKENDS:
      return (
        <>
          <BlankDay cards={BLANK_CARDS.slice(0, CARDS_PER_DAY)} />
          <BlankDay cards={BLANK_CARDS.slice(CARDS_PER_DAY, 2 * CARDS_PER_DAY)} />
        </>
      );
    case LIST_LAYOUT.MONTHS:
      return (
        <>
          <BlankMonth cards={BLANK_CARDS.slice(0, CARDS_PER_MONTH)} />
          <BlankMonth cards={BLANK_CARDS.slice(CARDS_PER_MONTH, 2 * CARDS_PER_MONTH)} />
        </>
      );
    case LIST_LAYOUT.POSTERS:
      return (
        <BlankCards cards={BLANK_CARDS} className={POSTER_GRID_CLASS} shape={CARD_SHAPE.STANDING} />
      );
    case LIST_LAYOUT.ROWS:
      return <BlankCards cards={BLANK_CARDS} className={ROW_GRID_CLASS} shape={CARD_SHAPE.LYING} />;
  }
};

const BlankDay = ({ cards }: Pick<BlankCardsProps, 'cards'>) => (
  <div className="explore-day">
    <p className="explore-date">
      <span className="display text-[2.75rem] lg:text-[3.5rem]">
        <BlankText width="1.1em" />
      </span>
      <span className="leading-tight font-bold">
        <BlankText width="9ch" />
        <br />
        <BlankText width="7ch" />
      </span>
    </p>
    <BlankCards cards={cards} className={ROW_GRID_CLASS} shape={CARD_SHAPE.LYING} />
  </div>
);

const BlankMonth = ({ cards }: Pick<BlankCardsProps, 'cards'>) => (
  <div className="explore-month">
    <p className="display explore-month-name">
      <BlankText width="4em" />
    </p>
    <ul className="grid min-w-0 gap-9 lg:gap-11">
      {cards.map(([title, venue]) => (
        <li key={title} className="explore-festival">
          <BlankShowCard title={title} venue={venue} shape={CARD_SHAPE.LYING} />
          <div aria-hidden className="opacity-40">
            <MonthStrip month={null} days={BLANK_MONTH_DAYS} />
          </div>
        </li>
      ))}
    </ul>
  </div>
);

const BlankCards = ({ cards, className, shape }: BlankCardsProps) => (
  <ul className={className}>
    {cards.map(([title, venue]) => (
      <li key={title}>
        <BlankShowCard title={title} venue={venue} shape={shape} />
      </li>
    ))}
  </ul>
);
