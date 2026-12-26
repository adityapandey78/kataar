'use client';
import { DropMenu } from '@/common/components/controls';
import { Leave, Plus, Settings, Swap } from '@/common/components/icons';
import { SoundSwitch } from '@/common/components/sound-switch';
import { ActionLink, TextButton } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useSwitchAccount } from '@/modules/dashboard/hooks/use-switch-account';

export const AccountMenu = () => {
  const { account, active } = useAccount();
  const { busy, openingId, isLoggingOut, error, openOrganization, logOut } = useSwitchAccount();
  const { name, email } = account.user;
  const otherOrganizations = account.organizations.filter(({ id }) => id !== active.id);
  return (
    <DropMenu
      title="Your account"
      buttonContent={getInitials(name || email)}
      aria-label={`Your account, ${email}`}
      data-name={email}
      className="btn w-11 !px-0"
      data-size="small"
      data-tone="quiet"
    >
      {(close) => (
        <>
          <p className="font-bold break-words">{name}</p>
          <p className="break-words text-mute">{email}</p>
          <p className="mt-1 text-mute">
            {ROLES[active.role].name} at {active.name}
          </p>
          {error && (
            <p role="alert" className="mt-2 font-medium text-alert">
              {error}
            </p>
          )}
          <ul className="mt-4 border-t border-line pt-2">
            {otherOrganizations.map((organization) => (
              <li key={organization.id}>
                <TextButton
                  busy={openingId === organization.id}
                  disabled={busy}
                  className="gap-3 text-left"
                  onClick={() => openOrganization(organization, active.name)}
                >
                  <Swap />
                  Switch to {organization.name}
                </TextButton>
              </li>
            ))}
            <MenuLinks onOpenSettings={close} />
            <li>
              <SoundSwitch />
            </li>
            <li>
              <TextButton busy={isLoggingOut} disabled={busy} className="gap-3" onClick={logOut}>
                <Leave />
                Log out
              </TextButton>
            </li>
          </ul>
        </>
      )}
    </DropMenu>
  );
};

const MenuLinks = ({ onOpenSettings }: { onOpenSettings(): void }) => (
  <>
    <li>
      <ActionLink href={ROUTE.SETTINGS} className="gap-3" onClick={onOpenSettings}>
        <Settings />
        Settings
      </ActionLink>
    </li>
    <li>
      <ActionLink href={ROUTE.WELCOME} className="gap-3">
        <Plus />
        Add an organization
      </ActionLink>
    </li>
    <li>
      <ActionLink href="/" className="gap-3">
        <Swap />
        Switch to buying
      </ActionLink>
    </li>
  </>
);

const getInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join('');
