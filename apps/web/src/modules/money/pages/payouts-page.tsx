'use client';
import { PERMISSION } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { Help } from '@/common/components/controls';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { BlankRows, NothingYet, Panel } from '@/common/components/panel';
import { LoadingOrError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { BankAccountPanel } from '@/modules/money/components/bank-account-panel';
import { MoneyTabs } from '@/modules/money/components/money-tabs';
import {
  AccountProblemNotice,
  AccountSavedNotice,
} from '@/modules/money/components/payout-notices';
import { PayoutRows } from '@/modules/money/components/payout-rows';
import { MoneyElsewhere, UnpaidMoney } from '@/modules/money/components/unpaid-money';
import { payoutsQuery } from '@/modules/money/services/payouts-api';
import type { Payouts } from '@/modules/money/types/services';

const COLUMNS = 'grid grid-cols-1 items-start gap-x-16 gap-y-14 lg:grid-cols-2';

export const PayoutsPage = () => {
  return useAccount().can(PERMISSION.PAYOUT_READ) ? <LoadedPayouts /> : <NoAccess to="payouts" />;
};

const LoadedPayouts = () => {
  const { data: payouts, error, reload } = useApiQuery(payoutsQuery);
  return (
    <Page showId={payouts?.upcoming[0]?.event.id}>
      <PageTitle>Money</PageTitle>
      <MoneyTabs />
      {(error || !payouts) && (
        <LoadingOrError what="your payouts" error={error} onRetry={reload} isMain>
          <BlankOverview />
        </LoadingOrError>
      )}
      {payouts && <Overview payouts={payouts} />}
    </Page>
  );
};

const BlankOverview = () => (
  <div className={COLUMNS}>
    <Panel title="Not paid out yet">
      <p className="display text-[6rem]">
        <BlankText width="3em" />
      </p>
      <p className="mt-4 text-lg">
        <BlankText width="34ch" />
      </p>
    </Panel>
    <Panel title="Payouts">
      <BlankRows rows={3} />
    </Panel>
  </div>
);

const Overview = ({ payouts }: { payouts: Payouts }) => {
  const canManage = useAccount().can(PERMISSION.PAYOUT_ACCOUNT_MANAGE);
  const { account, elsewhere } = payouts;
  return (
    <div className="grid gap-12">
      <AccountSavedNotice payouts={payouts} />
      <AccountProblemNotice payouts={payouts} canManage={canManage} />
      <div className={COLUMNS}>
        <div className="grid min-w-0 gap-14">
          <UnpaidMoney payouts={payouts} />
          {elsewhere.length > 0 && <MoneyElsewhere amounts={elsewhere} />}
        </div>
        <div className="grid min-w-0 gap-14">
          <Panel
            title="Payouts"
            help={
              <Help about="a payout">
                One transfer from Kataar to your bank, made in the morning, for every event whose
                money is ready.
              </Help>
            }
          >
            {payouts.payouts.length > 0 ? (
              <PayoutRows payouts={payouts.payouts} />
            ) : (
              <NothingYet title="No payouts yet" />
            )}
          </Panel>
          {account && <BankAccountPanel account={account} canManage={canManage} />}
        </div>
      </div>
    </div>
  );
};
