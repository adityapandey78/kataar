'use client';
import { ROUTE } from '@/common/constants/routes';
import { LOGGED_OUT } from '@/common/helpers/account-messages';
import { useAction } from '@/common/hooks/use-action';
import { signOut, switchOrganization } from '@/common/services/account';
import type { Account } from '@/common/types/services';
import { switchMessages } from '@/modules/dashboard/helpers/dashboard-messages';

/** Full page loads: nothing of the previous person or organization may stay on screen. */
const loadPage = (path: string) => window.location.assign(path);

export const useSwitchAccount = () => {
  const { busy, pressed, error, run } = useAction();
  return {
    busy,
    openingId: busy ? pressed : undefined,
    isLoggingOut: busy && !pressed,
    error,
    openOrganization: (
      { id, name }: Pick<Account['organizations'][number], 'id' | 'name'>,
      openName?: string,
    ) =>
      void run(() => switchOrganization(id), switchMessages(name, openName), {
        buttonName: id,
        navigate: () => loadPage(ROUTE.DASHBOARD),
      }),
    logOut: () => void run(signOut, LOGGED_OUT, { navigate: () => loadPage('/') }),
  };
};
