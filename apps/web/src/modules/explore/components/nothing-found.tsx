import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { replayEarlyPress } from '@/common/helpers/early-press';
import { ActiveFilterChips } from '@/modules/explore/components/active-filter-chips';
import { explainEmptyResult } from '@/modules/explore/helpers/empty-result';
import { listActiveFilters } from '@/modules/explore/helpers/filters';
import type { NothingFoundProps } from '@/modules/explore/types/components';

export const NothingFound = ({ filters, city, counts, now, onChange }: NothingFoundProps) => {
  const { title, text, nextSteps, canRemoveFilters } = explainEmptyResult(
    filters,
    city,
    counts,
    Date.parse(now),
  );
  const hasNextSteps = nextSteps.length > 0;
  return (
    <div className="pt-6 pb-10 lg:pt-10">
      <Empty
        title={title}
        reason={hasNextSteps ? EMPTY_REASON.NO_MATCH : EMPTY_REASON.NOTHING_YET}
        size={EMPTY_SIZE.PART}
      >
        {text}
      </Empty>
      {canRemoveFilters && (
        <div className="mt-5">
          <ActiveFilterChips activeFilters={listActiveFilters(filters)} onChange={onChange} />
        </div>
      )}
      {hasNextSteps && (
        <div className="mt-8 flex flex-wrap gap-3.5">
          {nextSteps.map((nextStep) => (
            <Button
              key={nextStep.label}
              ref={replayEarlyPress}
              onClick={() => onChange(nextStep.filters)}
            >
              {nextStep.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};
