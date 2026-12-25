'use client';
import { useCallback } from 'react';
import { EXPLORE_STATE } from '@kataar/shared';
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
  /** What is ahead. Some of it Kataar may have stopped, or taken off Explore. */
  upcoming: Show[];
  now: string;
  invitations: Team['invitations'];
}

/** Everything that waits for a person, each with the one thing that settles it. Nothing at all when nothing waits. */
export const NeedsYou = ({ refused, drafts, upcoming: ahead, invitations, now }: Props) => {
  const { account } = useAccount();
  const until = useCallback(
    (iso: string) => formatWhen(iso, account.preferences),
    [account.preferences],
  );
  // Nothing is left to settle with one that is cancelled
  const upcoming = ahead.filter(({ cancelledAt }) => cancelledAt === null);
  const stopped = upcoming.filter(({ stoppedBecause }) => stoppedBecause !== null);
  const takenOff = upcoming.filter(
    ({ stoppedBecause, explore }) =>
      stoppedBecause === null && explore.state === EXPLORE_STATE.TAKEN_OFF,
  );
  // One answer for all their events
  const notYet = upcoming.find(({ explore }) => explore.state === EXPLORE_STATE.NOT_YET);
  const count =
    refused.length +
    stopped.length +
    takenOff.length +
    (notYet ? 1 : 0) +
    drafts.length +
    invitations.length;
  if (count === 0) {
    return null;
  }
  return (
    <Panel
      title="Needs you"
      icon={<Alert className="size-6 text-alert" />}
      aside={<span className="font-bold text-alert">{count}</span>}
    >
      <Rows>
        {refused.map(({ id, buyer, totalMinor, bookingFeeMinor, currency, event }) => (
          <Row
            key={id}
            title={
              <span className="text-alert">{`${formatMoney(totalMinor + bookingFeeMinor, currency)} did not reach ${buyer?.email ?? 'the buyer'}`}</span>
            }
            detail={`The refund for ${event.name} was refused.`}
            action={
              <ActionLink
                href={`/dashboard/orders/${id}`}
                aria-label={`Open the order of ${buyer?.email ?? 'the buyer'}`}
              >
                Open order
              </ActionLink>
            }
          />
        ))}
        {stopped.map(({ id, name, stoppedBecause }) => (
          <Row
            key={id}
            title={`Sales of ${name} are stopped by Kataar`}
            detail={stoppedBecause}
            action={<OpenEvent id={id} name={name} />}
          />
        ))}
        {takenOff.map(({ id, name, explore }) => (
          <Row
            key={id}
            title={`${name} is off Explore`}
            detail={explore.reason}
            action={<OpenEvent id={id} name={name} />}
          />
        ))}
        {notYet && (
          <Row
            title="Your store is not on Explore yet"
            detail={`${notYet.explore.reason ?? ''} Answer our email once that is done.`.trim()}
            action={<ActionLink href="/dashboard/settings">Open settings</ActionLink>}
          />
        )}
        {drafts.map(({ id, name, venue, ...times }) => (
          <Row
            key={id}
            title={`${name} is a draft`}
            detail={`${eventDays(times, venue.timezone, now)}, ${venue.name}. Nobody can buy it yet.`}
            action={<OpenEvent id={id} name={name} />}
          />
        ))}
        {invitations.map(({ id, email, role, expiresAt }) => (
          <Row
            key={id}
            title={`${email} has not joined yet`}
            detail={`${ROLES[role].name}. The invitation ends ${until(expiresAt)}.`}
            action={<ActionLink href="/dashboard/team">Open team</ActionLink>}
          />
        ))}
      </Rows>
    </Panel>
  );
};

const OpenEvent = ({ id, name }: { id: string; name: string }) => (
  <ActionLink href={`/dashboard/shows/${id}`} aria-label={`Open ${name}`}>
    Open event
  </ActionLink>
);
