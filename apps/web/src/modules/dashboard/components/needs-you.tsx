'use client';
import { useCallback } from 'react';
import { Alert } from '@/common/components/icons';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { eventDays } from '@/common/helpers/event-days';
import { formatMoney } from '@/common/helpers/format';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { Order, Show } from '@/common/services/sales';
import type { Team } from '@/common/services/team';

interface Props {
  refused: Order[];
  drafts: Show[];
  now: string;
  invitations: Team['invitations'];
}

/** Everything that waits for a person, each with the one thing that settles it. Nothing at all when nothing waits. */
export function NeedsYou({ refused, drafts, invitations, now }: Props) {
  const { account } = useAccount();
  const until = useCallback((iso: string) => formatWhen(iso, account.preferences), [account.preferences]);
  const count = refused.length + drafts.length + invitations.length;
  if (count === 0) return null;
  return (
    <Panel title="Needs you" icon={<Alert className="size-6 text-alert" />} aside={<span className="font-bold text-alert">{count}</span>}>
      <Rows>
        {refused.map(({ id, buyer, totalMinor, bookingFeeMinor, currency, event }) => (
          <Row
            key={id}
            title={<span className="text-alert">{`${formatMoney(totalMinor + bookingFeeMinor, currency)} did not reach ${buyer?.email ?? 'the buyer'}`}</span>}
            detail={`The refund for ${event.name} was refused.`}
            action={
              <ActionLink href={`/dashboard/orders/${id}`} aria-label={`Open the order of ${buyer?.email ?? 'the buyer'}`}>
                Open order
              </ActionLink>
            }
          />
        ))}
        {drafts.map(({ id, name, venue, ...times }) => (
          <Row
            key={id}
            title={`${name} is a draft`}
            detail={`${eventDays(times, venue.timezone, now)}, ${venue.name}. Nobody can buy it yet.`}
            action={
              <ActionLink href={`/dashboard/shows/${id}`} aria-label={`Open ${name}`}>
                Open event
              </ActionLink>
            }
          />
        ))}
        {invitations.map(({ id, email, role, expiresAt }) => (
          <Row key={id} title={`${email} has not joined yet`} detail={`${ROLES[role].name}. The invitation ends ${until(expiresAt)}.`} action={<ActionLink href="/dashboard/team">Open team</ActionLink>} />
        ))}
      </Rows>
    </Panel>
  );
}
