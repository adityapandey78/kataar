import { BlankShowCard } from '@/common/components/show-card';
import { Strokes } from '@/common/components/strokes';
import { Loading } from '@/common/components/waiting';
import { CARD_SHAPE } from '@/common/constants/looks';
import { MonthStrip } from '@/modules/explore/components/month-list';
import { RESULT_GRID, ROWS } from '@/modules/explore/components/result-list';
import { LIST_LAYOUT } from '@/modules/explore/constants/page';
import type { View } from '@/modules/explore/helpers/page';

/** Names are not all as long as each other. */
const BLANKS = [
  ['82%', '56%'],
  ['64%', '70%'],
  ['90%', '48%'],
  ['58%', '62%'],
  ['74%', '54%'],
  ['88%', '66%'],
  ['52%', '58%'],
  ['78%', '50%'],
] as const;
const OF_A_DAY = 4;
const OF_A_MONTH = 3;

/** The list before anybody knows what is on it. */
export const BlankResults = ({ view }: { view: View }) => (
  <Loading what="events" lead>
    <Blank view={view} />
  </Loading>
);

const Blank = ({ view }: { view: View }) => {
  switch (view) {
    case LIST_LAYOUT.DAYS:
    case LIST_LAYOUT.WEEKENDS:
      return [0, 1].map((day) => (
        <BlankDay key={day} cards={BLANKS.slice(day * OF_A_DAY, (day + 1) * OF_A_DAY)} />
      ));
    case LIST_LAYOUT.MONTHS:
      return [0, 1].map((month) => (
        <BlankMonth
          key={month}
          cards={BLANKS.slice(month * OF_A_MONTH, (month + 1) * OF_A_MONTH)}
        />
      ));
    case LIST_LAYOUT.POSTERS:
      return <Cards cards={BLANKS} className={RESULT_GRID} />;
    case LIST_LAYOUT.ROWS:
      return <Cards cards={BLANKS} className={ROWS} lying />;
  }
};

const FLAT = Array<'day'>(31).fill('day');
/** Nobody knows yet which days are tall. */
const BlankMonth = ({ cards }: { cards: readonly BlankCard[] }) => (
  <div className="explore-month">
    <p className="display explore-month-name">
      <Strokes w="4em" />
    </p>
    <ul className="grid min-w-0 gap-9 lg:gap-11">
      {cards.map(([title, venue]) => (
        <li key={title} className="explore-festival">
          <BlankShowCard title={title} venue={venue} shape={CARD_SHAPE.LYING} />
          <FlatMonth />
        </li>
      ))}
    </ul>
  </div>
);
const FlatMonth = () => (
  <div aria-hidden className="opacity-40">
    <MonthStrip month={null} days={FLAT} />
  </div>
);

const BlankDay = ({ cards }: { cards: readonly BlankCard[] }) => (
  <div className="explore-day">
    <p className="explore-date">
      <span className="display text-[2.75rem] lg:text-[3.5rem]">
        <Strokes w="1.1em" />
      </span>
      <span className="leading-tight font-bold">
        <Strokes w="9ch" />
        <br />
        <Strokes w="7ch" />
      </span>
    </p>
    <Cards cards={cards} className={ROWS} lying />
  </div>
);

type BlankCard = (typeof BLANKS)[number];
const Cards = ({
  cards,
  className,
  lying = false,
}: {
  cards: readonly BlankCard[];
  className: string;
  lying?: boolean;
}) => (
  <ul className={className}>
    {cards.map(([title, venue]) => (
      <li key={title}>
        <BlankShowCard
          title={title}
          venue={venue}
          shape={lying ? CARD_SHAPE.LYING : CARD_SHAPE.STANDING}
        />
      </li>
    ))}
  </ul>
);
