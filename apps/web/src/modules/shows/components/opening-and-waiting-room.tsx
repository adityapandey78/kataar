import { EVENT_STATUS, PERMISSION, salesEndOf } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { Panel } from '@/common/components/panel';
import { LoadingOrError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { useServerClock } from '@/common/hooks/use-server-time';
import { OpeningPanel } from '@/modules/shows/components/opening-panel';
import { RoomPanel } from '@/modules/shows/components/room-panel';
import { changeOpening, roomQuery } from '@/modules/shows/services/shows-api';
import type { ShowPanelsProps } from '@/modules/shows/types/components';

/** The queue moves faster than sales do. */
const ROOM_REFRESH_MS = 3_000;

export const OpeningAndWaitingRoom = ({
  sales: { show, now },
  data: { seriesScope, reloadAll },
}: ShowPanelsProps) => {
  const { account, can } = useAccount();
  const { id, name, status, startsAt, salesOpenAt, waitingRoom, venue } = show;
  const clock = useServerClock(now, salesOpenAt !== null);
  const hasRoom = waitingRoom && Date.parse(now) < Date.parse(salesEndOf(show));
  const room = useApiQuery(hasRoom ? roomQuery(id) : null, { refetchInterval: ROOM_REFRESH_MS });
  const opensLater =
    status !== EVENT_STATUS.CLOSED && salesOpenAt !== null && clock < Date.parse(salesOpenAt);
  return (
    <>
      {opensLater && (
        <OpeningPanel
          name={name}
          opensAt={salesOpenAt}
          startsAt={startsAt}
          timezone={venue.timezone}
          waitingRoom={waitingRoom}
          joined={room.data?.joined ?? null}
          now={clock}
          mayChange={can(PERMISSION.CATALOG_WRITE)}
          hourCycle={account.preferences.hourCycle}
          onSave={(opening) =>
            seriesScope.ask((scope) => changeOpening(id, opening, scope)).then(reloadAll)
          }
        />
      )}
      {hasRoom &&
        (room.data ? (
          <RoomPanel figures={room.data} opensAt={salesOpenAt} now={clock} />
        ) : (
          <BlankRoomPanel error={room.error} onRetry={room.reload} />
        ))}
    </>
  );
};

const BlankRoomPanel = ({ error, onRetry }: { error: string | null; onRetry(): unknown }) => (
  <Panel title="Waiting room">
    <LoadingOrError what="the waiting room" error={error} onRetry={onRetry}>
      <p className="border-t border-line pt-5 text-lg">
        <BlankText width="60%" />
      </p>
    </LoadingOrError>
  </Panel>
);
