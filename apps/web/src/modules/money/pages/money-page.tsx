'use client';
import { PAYOUT_CURRENCY, PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Panel } from '@/common/components/panel';
import { BlankSalesReceipt, SalesReceipt } from '@/common/components/receipt';
import { ActionLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { formatMoney } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { moneyQuery } from '@/common/services/sales';
import type { Money } from '@/common/types/services';
import { MoneyByEvent, BlankMoneyByEvent } from '@/modules/money/components/money-by-event';
import { MoneyTabs } from '@/modules/money/components/money-tabs';

const COLUMNS = 'grid items-start gap-x-16 gap-y-14 lg:grid-cols-[25rem_minmax(0,1fr)]';
const EMPTY_RECEIPT = {
  currency: PAYOUT_CURRENCY,
  salesMinor: 0,
  refundedMinor: 0,
  feeMinor: 0,
  gstMinor: 0,
  yoursMinor: 0,
};

export const MoneyPage = () => {
  return useAccount().can(PERMISSION.ORDER_READ) ? <MoneyOverview /> : <NoAccess to="money" />;
};

const MoneyOverview = () => {
  const { active, can } = useAccount();
  const { data, error, reload } = useApiQuery(moneyQuery);
  return (
    <Page showId={data?.shows[0]?.event.id}>
      <PageTitle>Money</PageTitle>
      <MoneyTabs />
      {(error || !data) && (
        <LoadingOrError what="your money" error={error} onRetry={reload} isMain>
          <div className={COLUMNS}>
            <BlankSalesReceipt title={active.name} />
            <Panel title="By event">
              <BlankMoneyByEvent rows={4} />
            </Panel>
          </div>
        </LoadingOrError>
      )}
      {data?.totals.length === 0 && (
        <Empty
          title="No money yet"
          size={EMPTY_SIZE.PART}
          picture={<SalesReceipt receipt={EMPTY_RECEIPT} title={active.name} />}
        >
          From the first paid ticket, this page shows what your tickets sold for, Kataar&apos;s fee
          and what is yours.
        </Empty>
      )}
      {data && data.totals.length > 0 && (
        <div className={COLUMNS}>
          <div className="grid gap-10">
            {data.totals.map((total) => (
              <div key={total.currency}>
                <SalesReceipt receipt={total} title={active.name} />
                <MoneyNotInReceipt total={total} />
              </div>
            ))}
            {can(PERMISSION.PAYOUT_READ) && (
              <ActionLink href={ROUTE.PAYOUTS}>See when it is paid</ActionLink>
            )}
          </div>
          <Panel title="By event">
            <MoneyByEvent shows={data.shows} />
          </Panel>
        </div>
      )}
    </Page>
  );
};

const MoneyNotInReceipt = ({
  total: { owedToBuyersMinor, outsideMinor, currency },
}: {
  total: Money['totals'][number];
}) => {
  return (
    <div className="mt-7 grid gap-3 px-1">
      {owedToBuyersMinor > 0 && (
        <p>
          <strong className="figures block text-lg">
            {formatMoney(owedToBuyersMinor, currency)}
          </strong>{' '}
          <span className="text-mute">On its way back to buyers, booking fees included</span>
        </p>
      )}
      {outsideMinor > 0 && (
        <p>
          <strong className="figures block text-lg">{formatMoney(outsideMinor, currency)}</strong>{' '}
          <span className="text-mute">Sold outside Kataar&apos;s payments, not counted above</span>
        </p>
      )}
    </div>
  );
};
