'use client';
import { BlankText } from '@/common/components/blank-text';
import { Empty } from '@/common/components/empty';
import { BlankRows, Panel } from '@/common/components/panel';
import { BlankSalesReceipt, SalesReceipt } from '@/common/components/receipt';
import { TextButton } from '@/common/components/text-button';
import { EMPTY_REASON } from '@/common/constants/looks';
import { rangeInWords } from '@/common/helpers/calendar';
import { formatCount, formatMoney } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { BlankDayStrokes, DayStrokes } from '@/modules/money/components/day-strokes';
import { DownloadOrders } from '@/modules/money/components/download-orders';
import { MoneyByEvent } from '@/modules/money/components/money-by-event';
import { SalesByDayTable } from '@/modules/money/components/sales-by-day-table';
import { toStrokes } from '@/modules/money/helpers/daily-sales';
import type { Report, ReportQuestion } from '@/modules/money/types/services';

const COLUMNS = 'grid grid-cols-1 items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_25rem]';
const BIG_NUMBER = 'display text-[6rem] !leading-none';

export const BlankReport = () => {
  const { active } = useAccount();
  return (
    <div className={COLUMNS}>
      <div className="grid min-w-0 gap-14">
        <Panel title="Tickets sold">
          <p className={BIG_NUMBER}>
            <BlankText width="1.6em" />
          </p>
          <p className="mt-4 text-lg">
            <BlankText width="30ch" />
          </p>
        </Panel>
        <Panel title="Day by day">
          <BlankDayStrokes />
        </Panel>
      </div>
      <BlankSalesReceipt title={active.name} />
      <Panel title="By event">
        <BlankRows rows={2} />
      </Panel>
    </div>
  );
};

export const ReportResult = ({
  asked,
  report,
  isDefaultPeriod,
  onShowDefaultPeriod,
}: {
  asked: ReportQuestion;
  report: Report;
  isDefaultPeriod: boolean;
  onShowDefaultPeriod(): void;
}) => {
  const { days, shows } = report;
  if (!report.everSold) {
    return (
      <Empty reason={EMPTY_REASON.NOTHING_YET} title="No sales yet">
        This report starts with the first ticket sold.
      </Empty>
    );
  }
  if (days.length === 0) {
    return (
      <Empty
        reason={EMPTY_REASON.NO_MATCH}
        title="Nothing sold in these days"
        action={
          !isDefaultPeriod && (
            <TextButton onClick={onShowDefaultPeriod}>Look at the last 30 days</TextButton>
          )
        }
      >
        {isDefaultPeriod && 'Choose a longer period to see older sales.'}
      </Empty>
    );
  }
  return (
    <div className={COLUMNS}>
      <div className="grid min-w-0 gap-14">
        <TicketsSold asked={asked} report={report} />
        <Panel title="Day by day">
          <DayStrokes strokes={toStrokes(days, asked)} />
        </Panel>
      </div>
      <Receipts totals={report.totals} />
      <div className="grid min-w-0 gap-14">
        {!asked.eventId && (
          <Panel title="By event">
            <MoneyByEvent shows={shows} />
          </Panel>
        )}
        <SalesByDayTable days={days} />
      </div>
    </div>
  );
};

const TicketsSold = ({
  asked,
  report: { tickets, refundedTickets, totals },
}: {
  asked: ReportQuestion;
  report: Report;
}) => {
  const outsideSales = totals.filter(({ outsideMinor }) => outsideMinor > 0);
  return (
    <Panel title="Tickets sold">
      <p className={`figures ${BIG_NUMBER}`}>{formatCount(tickets)}</p>
      <p className="mt-4 text-lg">{rangeInWords(asked)}, days in India.</p>
      {refundedTickets > 0 && (
        <p className="text-mute">{formatCount(refundedTickets)} of them cancelled since</p>
      )}
      {outsideSales.map(({ currency, outsideMinor }) => (
        <p key={currency} className="text-mute">
          {formatMoney(outsideMinor, currency)} sold outside Kataar&apos;s payments, not in the
          receipt
        </p>
      ))}
      <DownloadOrders asked={asked} />
    </Panel>
  );
};

const Receipts = ({ totals }: { totals: Report['totals'] }) => {
  const { active } = useAccount();
  const receipts = totals.filter(
    ({ salesMinor, refundedMinor }) => salesMinor > 0 || refundedMinor > 0,
  );
  if (receipts.length === 0) {
    return null;
  }
  return (
    <div className="grid gap-10 lg:row-span-2">
      {receipts.map((receipt) => (
        <SalesReceipt key={receipt.currency} receipt={receipt} title={active.name} />
      ))}
      <p className="px-1 text-[0.9375rem] leading-snug text-mute">
        A sale counts on the day it was made, and a refund on the day it was given. So days that are
        over never change.
      </p>
    </div>
  );
};
