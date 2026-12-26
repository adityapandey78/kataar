'use client';
import { EXPLORE_STATE } from '@kataar/shared';
import { Alert } from '@/common/components/icons';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { eventDatesText } from '@/common/helpers/event-days';
import { formatMoney } from '@/common/helpers/format';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import type { Order, Show, Team } from '@/common/types/services';
import type { NeedsYouProps } from '@/modules/dashboard/types/components';

export const NeedsYou = ({
  ordersWithRefusedRefund,
  drafts,
  upcoming,
  invitations,
  now,
}: NeedsYouProps) => {
  // Nothing is left to settle with one that is cancelled
  const ahead = upcoming.filter(({ cancelledAt }) => cancelledAt === null);
  const stopped = ahead.filter(({ stoppedBecause }) => stoppedBecause !== null);
  const takenOffExplore = ahead.filter(
    ({ stoppedBecause, explore }) =>
      stoppedBecause === null && explore.state === EXPLORE_STATE.TAKEN_OFF,
  );
  // One answer for all their events
  const notYetOnExplore = ahead.find(({ explore }) => explore.state === EXPLORE_STATE.NOT_YET);
  const count =
    ordersWithRefusedRefund.length +
    stopped.length +
    takenOffExplore.length +
    (notYetOnExplore ? 1 : 0) +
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
        {ordersWithRefusedRefund.map((order) => (
          <RefusedRefundRow key={order.id} order={order} />
        ))}
        {stopped.map((show) => (
          <EventRow
            key={show.id}
            show={show}
            title={`Sales of ${show.name} are stopped by Kataar`}
            detail={show.stoppedBecause}
          />
        ))}
        {takenOffExplore.map((show) => (
          <EventRow
            key={show.id}
            show={show}
            title={`${show.name} is off Explore`}
            detail={show.explore.reason}
          />
        ))}
        {notYetOnExplore && <StoreNotOnExploreRow reason={notYetOnExplore.explore.reason} />}
        {drafts.map((show) => (
          <EventRow
            key={show.id}
            show={show}
            title={`${show.name} is a draft`}
            detail={`${eventDatesText(show, show.venue.timezone, now)}, ${show.venue.name}. Nobody can buy it yet.`}
          />
        ))}
        {invitations.map((invitation) => (
          <InvitationRow key={invitation.id} invitation={invitation} />
        ))}
      </Rows>
    </Panel>
  );
};

const RefusedRefundRow = ({
  order: { id, buyer, totalMinor, bookingFeeMinor, currency, event },
}: {
  order: Order;
}) => {
  const refund = formatMoney(totalMinor + bookingFeeMinor, currency);
  const buyerName = buyer?.email ?? 'the buyer';
  return (
    <Row
      title={<span className="text-alert">{`${refund} did not reach ${buyerName}`}</span>}
      detail={`The refund for ${event.name} was refused.`}
      action={
        <ActionLink href={`${ROUTE.ORDERS}/${id}`} aria-label={`Open the order of ${buyerName}`}>
          Open order
        </ActionLink>
      }
    />
  );
};

const EventRow = ({
  show: { id, name },
  title,
  detail,
}: {
  show: Show;
  title: string;
  detail: string | null;
}) => (
  <Row
    title={title}
    detail={detail}
    action={
      <ActionLink href={`${ROUTE.EVENTS}/${id}`} aria-label={`Open ${name}`}>
        Open event
      </ActionLink>
    }
  />
);

const StoreNotOnExploreRow = ({ reason }: { reason: string | null }) => (
  <Row
    title="Your store is not on Explore yet"
    detail={`${reason ?? ''} Answer our email once that is done.`.trim()}
    action={<ActionLink href={ROUTE.SETTINGS}>Open settings</ActionLink>}
  />
);

const InvitationRow = ({
  invitation: { email, role, expiresAt },
}: {
  invitation: Team['invitations'][number];
}) => {
  const { preferences } = useAccount().account;
  return (
    <Row
      title={`${email} has not joined yet`}
      detail={`${ROLES[role].name}. The invitation ends ${formatWhen(expiresAt, preferences)}.`}
      action={<ActionLink href={ROUTE.TEAM}>Open team</ActionLink>}
    />
  );
};
