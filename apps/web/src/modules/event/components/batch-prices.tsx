import { BatchList } from '@/common/components/batch-list';
import type { BatchList as Batches } from '@/modules/event/helpers/batches';

/** What each batch costs and when, so that nobody finds out about the next price by paying it. */
export const BatchPrices = ({ lists }: { lists: Batches[] }) =>
  lists.map(({ ticketTypeId, ticketType, lines }) => (
    <div key={ticketTypeId} className="mt-6">
      {lists.length > 1 && <h3 className="mb-2 font-semibold text-mute">{ticketType}</h3>}
      <div className="rounded-xl bg-lifted px-5 shadow-[0_0_0_1px_var(--color-line)]">
        <BatchList label={lists.length > 1 ? `Prices of ${ticketType}` : 'Prices'} lines={lines} />
      </div>
    </div>
  ));
