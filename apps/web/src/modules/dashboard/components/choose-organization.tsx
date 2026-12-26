'use client';
import { Notice } from '@/common/components/notice';
import { PageTitle } from '@/common/components/page-title';
import { Panel, Row, Rows } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import type { Account } from '@/common/types/services';
import { useSwitchAccount } from '@/modules/dashboard/hooks/use-switch-account';

export const ChooseOrganization = ({
  organizations,
}: {
  organizations: Account['organizations'];
}) => {
  const { busy, openingId, error, openOrganization } = useSwitchAccount();
  return (
    <main className="mx-auto w-full max-w-xl px-5 pt-[12vh]">
      <PageTitle>Choose an organization</PageTitle>
      <p className="mb-10 text-lg text-mute">You are no longer on the team you had open.</p>
      <Panel title="Your organizations">
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <Rows>
          {organizations.map((organization) => (
            <Row
              key={organization.id}
              title={organization.name}
              detail={ROLES[organization.role].name}
              action={
                <TextButton
                  busy={openingId === organization.id}
                  disabled={busy}
                  aria-label={`Open ${organization.name}`}
                  onClick={() => openOrganization(organization)}
                >
                  Open
                </TextButton>
              }
            />
          ))}
        </Rows>
      </Panel>
    </main>
  );
};
