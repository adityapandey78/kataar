'use client';
import { PERMISSION } from '@kataar/shared';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { BlankFields } from '@/common/components/panel';
import { LoadingOrError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { ChangeAccountForm } from '@/modules/money/components/change-account-form';
import { NewAccountForm } from '@/modules/money/components/new-account-form';
import { payoutsQuery } from '@/modules/money/services/payouts-api';

export const PayoutAccountPage = () => {
  return useAccount().can(PERMISSION.PAYOUT_ACCOUNT_MANAGE) ? (
    <PayoutAccount />
  ) : (
    <NoAccess cannot="set up payouts" who="Only an owner can." />
  );
};

const PayoutAccount = () => {
  const { data, error, reload } = useApiQuery(payoutsQuery, { skipCache: true });
  return (
    <Page>
      <PageTitle>Payouts</PageTitle>
      {!data && (
        <LoadingOrError what="your bank details" error={error} onRetry={reload} isMain>
          <div className="max-w-xl">
            <BlankFields fields={3} />
          </div>
        </LoadingOrError>
      )}
      {data?.account && <ChangeAccountForm account={data.account} />}
      {data && !data.account && <NewAccountForm />}
    </Page>
  );
};
