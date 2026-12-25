import { BlankShowCard } from '@/common/components/show-card';
import { Strokes } from '@/common/components/strokes';
import { Loading } from '@/common/components/waiting';
import { RESULT_GRID } from '@/modules/explore/components/result-list';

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

/** The list before anybody knows what is on it. */
export const BlankResults = ({ byDate }: { byDate: boolean }) => (
  <Loading what="events" lead>
    {byDate ? [0, 1].map((day) => <BlankDay key={day} cards={BLANKS.slice(day * OF_A_DAY, (day + 1) * OF_A_DAY)} />) : <Cards cards={BLANKS} className={RESULT_GRID} />}
  </Loading>
);

const BlankDay = ({ cards }: { cards: readonly Blank[] }) => (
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
    <Cards cards={cards} className="grid gap-x-7 gap-y-8 lg:grid-cols-2" lying />
  </div>
);

type Blank = (typeof BLANKS)[number];
const Cards = ({ cards, className, lying = false }: { cards: readonly Blank[]; className: string; lying?: boolean }) => (
  <ul className={className}>
    {cards.map(([title, venue]) => (
      <li key={title}>
        <BlankShowCard title={title} venue={venue} shape={lying ? 'lying' : 'standing'} />
      </li>
    ))}
  </ul>
);
