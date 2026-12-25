'use client';
import { NoAccessHere } from '@/common/components/no-access';
import { useAccount } from '@/common/hooks/use-account';
import { ApiKeys } from '@/modules/settings/components/api-keys';
import { Webhooks } from '@/modules/settings/components/webhooks';

export const DevelopersPage = () => {
  const { can } = useAccount();
  if (!can('api_key.manage') && !can('webhook.manage')) {
    return <NoAccessHere to="developer settings" />;
  }
  return (
    <>
      {can('api_key.manage') && <ApiKeys />}
      {can('webhook.manage') && <Webhooks />}
    </>
  );
};
