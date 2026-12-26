'use client';
import { TextLink } from '@/common/components/text-link';
import { formatClock } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { activitySentence, getActorName } from '@/modules/settings/helpers/activity-text';
import type { LinkedName } from '@/modules/settings/types/helpers';
import type { ActivityEntry } from '@/modules/settings/types/services';

export const ActivityRow = ({ entry }: { entry: ActivityEntry }) => {
  const { account } = useAccount();
  return (
    <li className="gap-x-6 py-3 sm:flex sm:items-baseline sm:justify-between">
      <p className="min-w-0 break-words">
        <strong>{getActorName(entry)}</strong>{' '}
        {activitySentence(entry).map((part, i) =>
          typeof part === 'string' ? part : <Name key={i} {...part} />,
        )}
      </p>
      <time dateTime={entry.createdAt} className="figures shrink-0 text-mute">
        {formatClock(entry.createdAt, account.preferences)}
      </time>
    </li>
  );
};

const Name = ({ name, href }: LinkedName) =>
  href ? <TextLink href={href}>{name}</TextLink> : <strong>{name}</strong>;
