import type { FairnessReport, Json } from '@kataar/shared';
import { Panel, Row, Rows } from '@/common/components/panel';
import {
  robotCheckText,
  toBuyerRows,
  waitingTimesText,
} from '@/modules/shows/helpers/fairness-text';

export const FairnessPanel = ({
  report: { byTickets, check, waits },
}: {
  report: Json<FairnessReport>;
}) => {
  if (byTickets.length === 0 && !check && !waits) {
    return null;
  }
  return (
    <Panel title="Who got tickets">
      <Rows>
        {toBuyerRows(byTickets).map(([tickets, buyers]) => (
          <Row key={tickets} title={tickets} action={<span className="figures">{buyers}</span>} />
        ))}
      </Rows>
      <div className="mt-4 grid gap-3 text-mute">
        {check && <p>{robotCheckText(check)}</p>}
        {waits && <p>{waitingTimesText(waits)}</p>}
      </div>
    </Panel>
  );
};
