'use client';
import { useSearchParams } from 'next/navigation';
import { PERMISSION, REPORT_TIMEZONE } from '@kataar/shared';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { LoadingOrError } from '@/common/components/waiting';
import { todayIn } from '@/common/helpers/calendar';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { showNamesQuery } from '@/common/services/sales';
import { MoneyTabs } from '@/modules/money/components/money-tabs';
import { ReportFilterBar } from '@/modules/money/components/report-filter-bar';
import { BlankReport, ReportResult } from '@/modules/money/components/report-result';
import {
  DEFAULT_PERIOD,
  getPeriodDays,
  parseReportFilters,
  reportPath,
} from '@/modules/money/helpers/period';
import { reportQuery } from '@/modules/money/services/report-api';
import type { ReportFilters } from '@/modules/money/types/helpers';

const showFiltered = (filters: ReportFilters) =>
  window.history.replaceState(null, '', reportPath(filters));

export const ReportPage = () => {
  return useAccount().can(PERMISSION.ORDER_READ) ? <SalesOfPeriod /> : <NoAccess to="sales" />;
};

const SalesOfPeriod = () => {
  const filters = parseReportFilters(useSearchParams());
  const { period, eventId } = filters;
  const { from, to } = getPeriodDays(period, todayIn(REPORT_TIMEZONE));
  const { data, error, isPreviousData, reload } = useApiQuery(reportQuery({ from, to, eventId }), {
    keepPrevious: true,
  });
  const { data: shows } = useApiQuery(showNamesQuery);
  const isSearching = isPreviousData && !error;
  return (
    <Page>
      <PageTitle>Money</PageTitle>
      <MoneyTabs />
      <ReportFilterBar filters={filters} shows={shows ?? []} onChange={showFiltered} />
      <output className="sr-only">{isSearching && 'Looking'}</output>
      {(error || !data) && (
        <LoadingOrError what="your report" error={error} onRetry={reload} isMain>
          <BlankReport />
        </LoadingOrError>
      )}
      {data && (
        <div
          aria-busy={isSearching || undefined}
          className={`transition-opacity ${isSearching || error ? 'opacity-40' : ''}`}
        >
          <ReportResult
            key={Object.values(data.asked).join()}
            asked={data.asked}
            report={data.report}
            isDefaultPeriod={period === DEFAULT_PERIOD}
            onShowDefaultPeriod={() =>
              showFiltered({ period: DEFAULT_PERIOD, eventId: data.asked.eventId })
            }
          />
        </div>
      )}
    </Page>
  );
};
