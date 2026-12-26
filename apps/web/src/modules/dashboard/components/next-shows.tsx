'use client';
import { PERMISSION } from '@kataar/shared';
import { CreateEvent } from '@/common/components/create-event';
import { NothingYet, Panel, Rows } from '@/common/components/panel';
import { ShowRow } from '@/common/components/show-row';
import { ActionLink } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import type { Shows } from '@/common/types/services';

const MAX_SHOWS = 5;

export const NextShows = ({ shows, now }: Shows) => {
  const { active, can } = useAccount();
  return (
    <Panel title="Next events" aside={<ActionLink href={ROUTE.EVENTS}>All events</ActionLink>}>
      {shows.length === 0 && (
        <NothingYet
          title="Nothing coming up"
          action={can(PERMISSION.CATALOG_WRITE) && <CreateEvent />}
        >
          Every event is over or still a draft.
        </NothingYet>
      )}
      <Rows>
        {shows.slice(0, MAX_SHOWS).map((show) => (
          <ShowRow key={show.id} show={show} now={now} />
        ))}
      </Rows>
      {active.permissions.length === 0 && (
        <p className="pt-4 text-mute">{`${ROLES[active.role].name}: ${ROLES[active.role].summary}`}</p>
      )}
    </Panel>
  );
};
