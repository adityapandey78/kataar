import { BlankText } from '@/common/components/blank-text';
import { TextButton } from '@/common/components/text-button';
import { replayEarlyPress } from '@/common/helpers/early-press';
import { ActiveFilterChips } from '@/modules/explore/components/active-filter-chips';
import { clearFilters } from '@/modules/explore/helpers/filters';
import type { ResultSummaryProps } from '@/modules/explore/types/components';

export const ResultSummary = ({
  countText,
  hasFewEvents,
  isLoading,
  isSearching,
  filters,
  chips,
  onChange,
}: ResultSummaryProps) => (
  <div className="mt-4 mb-6 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
    <output className={hasFewEvents ? 'max-w-2xl text-lg text-mute' : 'figures font-bold'}>
      {isLoading && <BlankText width="16ch" />}
      {isSearching ? 'Looking' : countText}
    </output>
    <div inert={isLoading} className="contents">
      {chips.length > 0 && <ActiveFilterChips activeFilters={chips} onChange={onChange} />}
      {chips.length > 1 && (
        <TextButton ref={replayEarlyPress} onClick={() => onChange(clearFilters(filters, chips))}>
          Clear all
        </TextButton>
      )}
    </div>
  </div>
);
