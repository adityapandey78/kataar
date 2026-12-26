'use client';
import { CopyButton } from '@/common/components/copy-button';
import { Open } from '@/common/components/icons';
import { Panel } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { useAccount } from '@/common/hooks/use-account';

export const YourStore = ({ isBeingChecked }: { isBeingChecked: boolean }) => {
  const { active } = useAccount();
  const address = `${window.location.origin}/${active.slug}`;
  return (
    <Panel title="Your store">
      <p className="break-all text-mute">{address}</p>
      <div className="flex gap-6">
        <ActionLink href={`/${active.slug}`}>
          <Open />
          Open store
        </ActionLink>
        <CopyButton value={address} label="Copy link: your store">
          Copy link
        </CopyButton>
      </div>
      {isBeingChecked && (
        <p className="mt-3 text-mute">
          We are checking your store. It is on Explore within a working day, and your link works
          meanwhile.
        </p>
      )}
    </Panel>
  );
};
