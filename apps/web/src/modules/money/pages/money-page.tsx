'use client';
import { PAYOUT_CURRENCY, PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Panel } from '@/common/components/panel';
import { BlankReceipt, ReceiptPaper } from '@/common/components/receipt';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { formatMoney } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { moneyQuestion } from '@/common/services/sales';
import type { Money } from '@/common/types/services';
import { MoneyTabs } from '@/modules/money/components/money-tabs';
import { ShowMoney, ShowMoneyBlank } from '@/modules/money/components/show-money';

const COLUMNS = 'grid items-start gap-x-16 gap-y-14 lg:grid-cols-[25rem_minmax(0,1fr)]';
/** What a receipt looks like before the first sale. */
const NOTHING = {
  currency: PAYOUT_CURRENCY,
  salesMinor: 0,
  refundedMinor: 0,
  feeMinor: 0,
  gstMinor: 0,
  yoursMinor: 0,
};

export const MoneyPage = () => {
  return useAccount().can(PERMISSION.ORDER_READ) ? <Ledger /> : <NoAccess to="money" />;
};

const Ledger = () => {
  const { active, can } = useAccount();
  const { data, error, reload } = useAnswer(moneyQuestion);
  return (
    <Page showId={data?.shows[0]?.event.id}>
      <PageTitle>Money</PageTitle>
      <MoneyTabs />
      {(error || !data) && (
        <Waiting what="your money" error={error} onRetry={reload} lead>
          <div className={COLUMNS}>
            <BlankReceipt title={active.name} />
            <Panel title="By event">
              <ShowMoneyBlank rows={4} />
            </Panel>
          </div>
        </Waiting>
      )}
      {data?.totals.length === 0 && (
        <Empty
          title="No money yet"
          size={EMPTY_SIZE.PART}
          picture={<ReceiptPaper receipt={NOTHING} title={active.name} />}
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
                <ReceiptPaper receipt={total} title={active.name} />
                <Outside total={total} />
              </div>
            ))}
            {can(PERMISSION.PAYOUT_READ) && (
              <ActionLink href={ROUTE.PAYOUTS}>See when it is paid</ActionLink>
            )}
          </div>
          <Panel title="By event">
            <ShowMoney shows={data.shows} />
          </Panel>
        </div>
      )}
    </Page>
  );
};

const Outside = ({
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
