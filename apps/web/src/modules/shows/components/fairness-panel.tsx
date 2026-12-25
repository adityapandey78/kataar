import type { FairnessReport, Json } from '@kataar/shared';
import { Panel, Row, Rows } from '@/common/components/panel';
import { buyerRows, checkWords, waitWords } from '@/modules/shows/helpers/fairness';

/** Who got the tickets, who was stopped, and how long the others waited. Nothing until there is something to tell. */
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
        {buyerRows(byTickets).map(([tickets, buyers]) => (
          <Row key={tickets} title={tickets} action={<span className="figures">{buyers}</span>} />
        ))}
      </Rows>
      <div className="mt-4 grid gap-3 text-mute">
        {check && <p>{checkWords(check)}</p>}
        {waits && <p>{waitWords(waits)}</p>}
      </div>
    </Panel>
  );
};
