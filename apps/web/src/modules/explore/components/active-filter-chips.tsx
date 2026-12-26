import { Cross } from '@/common/components/icons';
import { replayEarlyPress } from '@/common/helpers/early-press';
import type { Filters } from '@/modules/explore/types/explore';
import type { ActiveFilter } from '@/modules/explore/types/helpers';

export const ActiveFilterChips = ({
  activeFilters,
  onChange,
}: {
  activeFilters: ActiveFilter[];
  onChange(filters: Filters): void;
}) => (
  <ul aria-label="Filters that are set" className="flex flex-wrap gap-2">
    {activeFilters.map(({ key, label, filtersWithout }) => (
      <li key={key} className="max-w-full">
        <button
          ref={replayEarlyPress}
          type="button"
          aria-label={`Remove ${label}`}
          data-name=""
          className="chip max-w-full gap-2.5"
          onClick={() => onChange(filtersWithout)}
        >
          <span className="truncate">{label}</span>
          <Cross className="size-4" />
        </button>
      </li>
    ))}
  </ul>
);
