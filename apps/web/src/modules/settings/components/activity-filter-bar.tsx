'use client';
import { DaysPill, Select } from '@/common/components/controls';
import { DROP_LOOK } from '@/common/constants/looks';
import { todayIn } from '@/common/helpers/calendar';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { type ActivityFilters, KIND_OPTIONS } from '@/modules/settings/helpers/activity-filters';
import { actorOptionsQuery } from '@/modules/settings/services/activity-api';

const EVERYONE = { value: '', label: 'Everyone' };

export const ActivityFilterBar = ({
  filters,
  timeZone,
  onChange,
}: {
  filters: ActivityFilters;
  timeZone: string;
  onChange(filters: ActivityFilters): void;
}) => {
  const { data: actors } = useApiQuery(actorOptionsQuery);
  return (
    <fieldset aria-label="Filters" className="mb-8 flex min-w-0 flex-wrap gap-2">
      <Select
        look={DROP_LOOK.PILL}
        label="Person"
        searchable
        value={filters.actor ?? ''}
        options={[EVERYONE, ...(actors ?? [])]}
        placeholder="One person"
        onChange={(value) => onChange({ ...filters, actor: value || null })}
      />
      <Select
        look={DROP_LOOK.PILL}
        label="Kind"
        searchable={false}
        value={filters.kind}
        options={KIND_OPTIONS}
        onChange={(value) => onChange({ ...filters, kind: value as ActivityFilters['kind'] })}
      />
      <DaysPill
        look={DROP_LOOK.PILL}
        label="Dates"
        placeholder="Any day"
        max={todayIn(timeZone)}
        value={filters.days}
        onChange={(days) => onChange({ ...filters, days })}
      />
    </fieldset>
  );
};
