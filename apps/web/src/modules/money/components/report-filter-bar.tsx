'use client';
import { REPORT_TIMEZONE } from '@kataar/shared';
import { DaysFilter, Select } from '@/common/components/controls';
import { DROP_LOOK } from '@/common/constants/looks';
import { todayIn } from '@/common/helpers/calendar';
import { toEventOptions } from '@/common/helpers/event-options';
import type { ShowName } from '@/common/types/services';
import { PERIOD_OPTIONS } from '@/modules/money/helpers/period';
import type { ReportFilters } from '@/modules/money/types/helpers';

export const ReportFilterBar = ({
  filters,
  shows,
  onChange,
}: {
  filters: ReportFilters;
  shows: ShowName[];
  onChange(filters: ReportFilters): void;
}) => (
  <fieldset aria-label="Filters" className="mb-10 flex min-w-0 flex-wrap gap-2">
    <DaysFilter
      label="Period"
      options={[...PERIOD_OPTIONS]}
      max={todayIn(REPORT_TIMEZONE)}
      value={filters.period}
      onChange={(period) => onChange({ ...filters, period: period as ReportFilters['period'] })}
    />
    <Select
      look={DROP_LOOK.PILL}
      label="Event"
      searchable
      value={filters.eventId ?? ''}
      options={toEventOptions(shows)}
      placeholder="One event"
      onChange={(eventId) => onChange({ ...filters, eventId: eventId || null })}
    />
  </fieldset>
);
