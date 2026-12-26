import type { ReactNode } from 'react';
import { EVENT_STATUS, PERMISSION } from '@kataar/shared';
import { CopyButton } from '@/common/components/copy-button';
import { Headline } from '@/common/components/headline';
import { Copy, Open, Ticket } from '@/common/components/icons';
import { ShowLabel } from '@/common/components/show-label';
import { ActionLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { eventDatesText } from '@/common/helpers/event-days';
import { useAccount } from '@/common/hooks/use-account';
import type { Sales } from '@/common/types/services';

export const ShowHeading = ({
  sales: { show, now },
  live,
  action,
}: {
  sales: Sales;
  live: ReactNode;
  action: ReactNode;
}) => {
  const { active, can } = useAccount();
  const path = `/${active.slug}/events/${show.id}`;
  return (
    <div>
      <Headline max={13}>{show.name}</Headline>
      <p className="mt-4 text-lg text-mute">
        {eventDatesText(show, show.venue.timezone, now)}, {show.venue.name}
      </p>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-6">
        <ShowLabel show={show} now={now} />
        {live}
        {show.status !== EVENT_STATUS.DRAFT && (
          <>
            <ActionLink href={path}>
              <Open />
              Open its page
            </ActionLink>
            <CopyButton value={window.location.origin + path} label={`Copy link: ${show.name}`}>
              Copy link
            </CopyButton>
          </>
        )}
        {can(PERMISSION.SALE_OPERATE) && show.status === EVENT_STATUS.ON_SALE && (
          <ActionLink href={`${ROUTE.EVENTS}/${show.id}/box-office`}>
            <Ticket />
            Sell at the door
          </ActionLink>
        )}
        {can(PERMISSION.CATALOG_WRITE) && !show.isPass && (
          <ActionLink href={`${ROUTE.NEW_EVENT}?from=${show.id}`}>
            <Copy />
            Make a copy
          </ActionLink>
        )}
        {action}
      </div>
    </div>
  );
};
