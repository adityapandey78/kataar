import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { answerPress } from '@/common/helpers/early-press';
import { SetChips } from '@/modules/explore/components/set-chips';
import { setFilters } from '@/modules/explore/helpers/filters';
import { whyNothing } from '@/modules/explore/helpers/nothing';
import type { Counts, Filters } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  city: string | null;
  counts: Counts;
  now: string;
  onChange(next: Filters): void;
}

/** Why there is nothing, and the ways out. */
export const NothingFound = ({ filters, city, counts, now, onChange }: Props) => {
  const { title, text, ways, pickOne } = whyNothing(filters, city, counts, Date.parse(now));
  return (
    <div className="pt-6 pb-10 lg:pt-10">
      <Empty
        title={title}
        line={ways.length > 0 ? EMPTY_REASON.NO_MATCH : EMPTY_REASON.NOTHING_YET}
        size={EMPTY_SIZE.PART}
      >
        {text}
      </Empty>
      {pickOne && (
        <div className="mt-5">
          <SetChips set={setFilters(filters)} onChange={onChange} />
        </div>
      )}
      {ways.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-3.5">
          {ways.map(({ label, next }) => (
            <Button key={label} ref={answerPress} onClick={() => onChange(next)}>
              {label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};
