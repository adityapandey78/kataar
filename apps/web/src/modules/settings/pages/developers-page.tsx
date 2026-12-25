'use client';
import { PERMISSION } from '@kataar/shared';
import { NoAccessHere } from '@/common/components/no-access';
import { useAccount } from '@/common/hooks/use-account';
import { ApiKeys } from '@/modules/settings/components/api-keys';
import { Webhooks } from '@/modules/settings/components/webhooks';

export const DevelopersPage = () => {
  const { can } = useAccount();
  if (!can(PERMISSION.API_KEY_MANAGE) && !can(PERMISSION.WEBHOOK_MANAGE)) {
    return <NoAccessHere to="developer settings" />;
  }
  return (
    <>
      {can(PERMISSION.API_KEY_MANAGE) && <ApiKeys />}
      {can(PERMISSION.WEBHOOK_MANAGE) && <Webhooks />}
    </>
  );
};
