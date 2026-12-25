'use client';
import { useSearchParams } from 'next/navigation';
import { PERMISSION, REPORT_TIMEZONE } from '@kataar/shared';
import { DaysFilter, Select } from '@/common/components/controls';
import { Empty } from '@/common/components/empty';
import { Download } from '@/common/components/icons';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Panel, RowsBlank } from '@/common/components/panel';
import { BlankReceipt, ReceiptPaper } from '@/common/components/receipt';
import { Strokes } from '@/common/components/strokes';
import { TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { DROP_LOOK, EMPTY_REASON } from '@/common/constants/looks';
import { rangeInWords, todayIn } from '@/common/helpers/calendar';
import { formatCount, formatDay, formatMoney } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { showNamesQuestion } from '@/common/services/sales';
import { DayStrokes, DayStrokesBlank } from '@/modules/money/components/day-strokes';
import { MoneyTabs } from '@/modules/money/components/money-tabs';
import { ShowMoney } from '@/modules/money/components/show-money';
import { daysOf, PERIODS, readReport, reportPath } from '@/modules/money/helpers/period';
import { downloadSays, whyNoFile } from '@/modules/money/helpers/says';
import { dayName, strokesOf } from '@/modules/money/helpers/strokes';
import { downloadOrders, reportQuestion } from '@/modules/money/services/report-api';
import type { ReportFilters } from '@/modules/money/types/helpers';
import type { Period, Report } from '@/modules/money/types/services';

const go = (filters: ReportFilters) => window.history.replaceState(null, '', reportPath(filters));

export const ReportPage = () => {
  return useAccount().can(PERMISSION.ORDER_READ) ? <SalesPeriod /> : <NoAccess to="sales" />;
};

const SalesPeriod = () => {
  const filters = readReport(useSearchParams());
  const { period, eventId } = filters;
  const { from, to } = daysOf(period, todayIn(REPORT_TIMEZONE));
  const { data, error, outdated, reload } = useAnswer(reportQuestion({ from, to, eventId }), {
    keep: true,
  });
  const { data: shows } = useAnswer(showNamesQuestion);
  const looking = outdated && !error;
  return (
    <Page>
      <PageTitle>Money</PageTitle>
      <MoneyTabs />
      <fieldset aria-label="Filters" className="mb-10 flex min-w-0 flex-wrap gap-2">
        <DaysFilter
          label="Period"
          options={[...PERIODS]}
          max={todayIn(REPORT_TIMEZONE)}
          value={period}
          onChange={(value) => go({ ...filters, period: value as ReportFilters['period'] })}
        />
        <Select
          look={DROP_LOOK.PILL}
          label="Event"
          searchable
          value={eventId ?? ''}
          options={[
            { value: '', label: 'Every event' },
            ...(shows ?? []).map(({ id, name, startsAt, timezone }) => ({
              value: id,
              label: name,
              note: formatDay(startsAt, timezone),
            })),
          ]}
          placeholder="One event"
          onChange={(value) => go({ ...filters, eventId: value || null })}
        />
      </fieldset>
      <output className="sr-only">{looking && 'Looking'}</output>
      {(error || !data) && (
        <Waiting what="your report" error={error} onRetry={reload} lead>
          <Blank />
        </Waiting>
      )}
      {data && (
        <div
          aria-busy={looking || undefined}
          className={`transition-opacity ${looking || error ? 'opacity-40' : ''}`}
        >
          <Answer key={Object.values(data.asked).join()} {...data} period={period} />
        </div>
      )}
    </Page>
  );
};

const COLUMNS = 'grid grid-cols-1 items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_25rem]';
const NUMBER = 'display text-[6rem] !leading-none';

const Blank = () => {
  const { active } = useAccount();
  return (
    <div className={COLUMNS}>
      <div className="grid min-w-0 gap-14">
        <Panel title="Tickets sold">
          <p className={NUMBER}>
            <Strokes w="1.6em" />
          </p>
          <p className="mt-4 text-lg">
            <Strokes w="30ch" />
          </p>
        </Panel>
        <Panel title="Day by day">
          <DayStrokesBlank />
        </Panel>
      </div>
      <BlankReceipt title={active.name} />
      <Panel title="By event">
        <RowsBlank rows={2} />
      </Panel>
    </div>
  );
};

const Answer = ({
  asked,
  report,
  period,
}: {
  asked: Period;
  report: Report;
  period: ReportFilters['period'];
}) => {
  const { active } = useAccount();
  const { days, tickets, refundedTickets, totals, shows } = report;
  if (!report.everSold) {
    return (
      <Empty line={EMPTY_REASON.NOTHING_YET} title="No sales yet">
        This report starts with the first ticket sold.
      </Empty>
    );
  }
  if (days.length === 0) {
    const usual = PERIODS[0].value;
    const elsewhere = period !== usual && (
      <TextButton onClick={() => go({ period: usual, eventId: asked.eventId })}>
        Look at the last 30 days
      </TextButton>
    );
    return (
      <Empty line={EMPTY_REASON.NO_MATCH} title="Nothing sold in these days" action={elsewhere}>
        {period === usual && 'Choose a longer period to see older sales.'}
      </Empty>
    );
  }
  const outside = totals.filter(({ outsideMinor }) => outsideMinor > 0);
  const receipts = totals.filter(
    ({ salesMinor, refundedMinor }) => salesMinor > 0 || refundedMinor > 0,
  );
  return (
    <div className={COLUMNS}>
      <div className="grid min-w-0 gap-14">
        <Panel title="Tickets sold">
          <p className={`figures ${NUMBER}`}>{formatCount(tickets)}</p>
          <p className="mt-4 text-lg">{rangeInWords(asked)}, days in India.</p>
          {refundedTickets > 0 && (
            <p className="text-mute">{formatCount(refundedTickets)} of them cancelled since</p>
          )}
          {outside.map(({ currency, outsideMinor }) => (
            <p key={currency} className="text-mute">
              {formatMoney(outsideMinor, currency)} sold outside Kataar&apos;s payments, not in the
              receipt
            </p>
          ))}
          <OrdersFile asked={asked} />
        </Panel>
        <Panel title="Day by day">
          <DayStrokes strokes={strokesOf(days, asked)} />
        </Panel>
      </div>
      {receipts.length > 0 && (
        <div className="grid gap-10 lg:row-span-2">
          {receipts.map((receipt) => (
            <ReceiptPaper key={receipt.currency} receipt={receipt} title={active.name} />
          ))}
          <p className="px-1 text-[0.9375rem] leading-snug text-mute">
            A sale counts on the day it was made, and a refund on the day it was given. So days that
            are over never change.
          </p>
        </div>
      )}
      <div className="grid min-w-0 gap-14">
        {!asked.eventId && (
          <Panel title="By event">
            <ShowMoney shows={shows} />
          </Panel>
        )}
        <EveryDay days={days} />
      </div>
    </div>
  );
};

const OrdersFile = ({ asked }: { asked: Period }) => {
  const { busy, error, run } = useAction(whyNoFile);
  return (
    <div className="mt-5">
      <TextButton busy={busy} onClick={() => void run(() => downloadOrders(asked), downloadSays)}>
        <Download />
        {busy ? 'Making the file' : 'Download orders'}
      </TextButton>
      {error && (
        <p role="alert" className="font-medium text-alert">
          {error}
        </p>
      )}
      <p className="text-[0.9375rem] text-mute">
        Has your buyers&apos; names and email addresses. Share it with care.
      </p>
    </div>
  );
};

const EveryDay = ({ days }: { days: Report['days'] }) => {
  return (
    <details className="border-y border-line">
      <summary className="min-h-11 cursor-pointer py-3.5 text-lg font-bold">Every day</summary>
      <table className="figures mb-4 w-full text-right">
        <thead className="text-mute">
          <tr>
            <th scope="col" className="py-2 text-left font-normal">
              Day
            </th>
            <th scope="col" className="font-normal">
              Tickets
            </th>
            <th scope="col" className="font-normal">
              Sold
            </th>
            <th scope="col" className="font-normal">
              Refunded
            </th>
          </tr>
        </thead>
        <tbody>
          {days.map(({ day, currency, tickets, salesMinor, refundedMinor }) => (
            <tr key={`${day} ${currency}`} className="border-t border-line">
              <th scope="row" className="py-2 text-left font-normal">
                {dayName(day)}
              </th>
              <td>{formatCount(tickets)}</td>
              <td>{formatMoney(salesMinor, currency)}</td>
              <td>{formatMoney(refundedMinor, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
};
