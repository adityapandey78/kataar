import { ConfirmButton } from '@/common/components/text-button';
import type { Show } from '@/common/services/sales';
import { closeSales, reopenSales } from '@/modules/shows/services/shows-api';

/** Closes the sales of an event, at the door too, or opens them again. */
export function SalesSwitch({ show: { id, name, status }, onChanged }: { show: Show; onChanged(): Promise<unknown> }) {
  switch (status) {
    case 'draft':
      return null;
    case 'on_sale':
      return (
        <ConfirmButton
          key={status}
          title={`Close sales for ${name}?`}
          body="Nobody new can buy, online or at the door. Buyers who are paying right now can still finish, and tickets already sold stay valid. You can reopen sales later."
          keep="Keep selling"
          onConfirm={() => closeSales(id).then(onChanged)}
        >
          Close sales
        </ConfirmButton>
      );
    case 'closed':
      return (
        <ConfirmButton key={status} title={`Reopen sales for ${name}?`} body="Tickets can be sold again at once, at the same prices. Online sales stop when the event starts." keep="Not yet" onConfirm={() => reopenSales(id).then(onChanged)}>
          Reopen sales
        </ConfirmButton>
      );
  }
}
