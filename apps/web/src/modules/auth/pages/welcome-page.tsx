'use client';
import { TextLink } from '@/common/components/text-link';
import { LoadingOrError } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery, renameUser } from '@/common/services/account';
import { Entrance } from '@/modules/auth/components/entrance';
import { StoreForm } from '@/modules/auth/components/store-form';
import { openStoreMessages } from '@/modules/auth/helpers/auth-messages';
import { useRedirect } from '@/modules/auth/hooks/use-redirect';
import { createOrganization } from '@/modules/auth/services/auth-api';
import type { NewStore } from '@/modules/auth/types/components';

const TITLE = 'Name your store';
const PROGRESS = 0.85;

export const WelcomePage = () => {
  const { data: account, error: accountError, reload } = useApiQuery(accountQuery);
  const { busy, error, run } = useAction(explainAuth);
  const isSignedOut = account === null;
  useRedirect(isSignedOut, loginPath(ROUTE.DASHBOARD));

  if (!account) {
    return (
      <Entrance title={accountError && TITLE} progress={PROGRESS}>
        <LoadingOrError what="your account" error={accountError} onRetry={reload} />
      </Entrance>
    );
  }

  const openStore = ({ name, slug, ownerName }: NewStore) => {
    const createStore = async () => {
      if (ownerName) {
        await renameUser(ownerName);
      }
      await createOrganization(name, slug);
    };
    void run(createStore, openStoreMessages(name), {
      navigate: () => window.location.assign(ROUTE.DASHBOARD),
    });
  };
  const isFirstStore = account.organizations.length === 0;
  return (
    <Entrance
      title={TITLE}
      progress={PROGRESS}
      error={error}
      footer={isFirstStore ? <WayOutForBuyers /> : <TextLink href={ROUTE.DASHBOARD}>Back</TextLink>}
    >
      <StoreForm needsOwnerName={!account.user.name} busy={busy} onSubmit={openStore} />
    </Entrance>
  );
};

const WayOutForBuyers = () => (
  <>
    Not here to sell? <TextLink href="/">Go back</TextLink>
  </>
);
