'use client';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { DevicesPanel } from '@/modules/settings/components/devices-panel';
import { PasskeysPanel } from '@/modules/settings/components/passkeys-panel';
import { PasswordPanel } from '@/modules/settings/components/password-panel';
import { sessionsQuery } from '@/modules/settings/services/settings-api';

export const SecurityPage = () => {
  // They are as good as passwords, so they are not kept for longer than they are shown
  const devices = useApiQuery(sessionsQuery, { skipCache: true });
  return (
    <>
      <PasswordPanel onChanged={devices.reload} />
      <PasskeysPanel />
      <DevicesPanel {...devices} />
    </>
  );
};
